import Foundation
import SwiftUI

struct TaskIntentRequest: Encodable, Sendable {
    struct Candidate: Codable, Sendable, Equatable {
        let id: String
        let title: String
    }
    let text: String
    let tasks: [Candidate]
}

struct TaskIntentDecision: Decodable, Sendable {
    let kind: String
    let targetId: String?
    let confidence: Double
    let sharedResources: Bool

    func destination(in candidates: [TaskIntentRequest.Candidate]) -> String? {
        guard confidence >= 0.92, !sharedResources, kind == "steer",
              let targetId, candidates.contains(where: { $0.id == targetId }) else { return nil }
        return targetId
    }
    var isIndependent: Bool { kind == "new" && targetId == nil && confidence >= 0.92 && !sharedResources }
}

extension ApiClient {
    func resolveTask(_ input: TaskIntentRequest) async throws -> TaskIntentDecision {
        try await request("POST", "/v1/tasks/resolve", body: input)
    }
}

/// Each lane has its own transcript, transport, model thread and audio controller.
@MainActor
struct ConcurrentTask: @MainActor Identifiable {
    var id: String { conversation.sessionId }
    let conversation: ConversationStore
    let speaker: Speaker
    let voice: VoiceController
    var title: String { String(conversation.activeTaskTitle.prefix(80)) }
    var isRunning: Bool { conversation.activeCorrelationId != nil }
    var status: String {
        if conversation.items.contains(where: { item in
            if case .confirmation(let c) = item { return c.decision == nil && c.correlationId == conversation.activeCorrelationId }; return false
        }) { return "Serve conferma" }
        if isRunning { return "In corso" }
        if conversation.canRecoverRequest { return "Da riprendere" }
        return "Risposta pronta"
    }
}

struct PendingTaskInput: Identifiable, Codable, Sendable {
    var id = UUID()
    let sourceId: String
    let text: String
    let inputMode: String
    let attachments: [DocumentRef]

    private struct File: Codable { let owner: String; let inputs: [PendingTaskInput] }
    private static var url: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        return base.appending(path: "Ernie/task-inputs.json")
    }
    static func save(_ inputs: [PendingTaskInput], owner: String) {
        if inputs.isEmpty { clearSaved(); return }
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if let data = try? JSONEncoder().encode(File(owner: owner, inputs: inputs)) {
            try? data.write(to: url, options: [.atomic, .completeFileProtection])
        }
    }
    static func load(owner: String) -> [PendingTaskInput] {
        guard let data = try? Data(contentsOf: url), let file = try? JSONDecoder().decode(File.self, from: data),
              file.owner == owner else { return [] }
        return file.inputs
    }
    static func clearSaved() { try? FileManager.default.removeItem(at: url) }
}

/// Secondary controls never reserve rows above or below the conversation.
struct ChatUtilitiesButton: View {
    let conversation: ConversationStore
    @Environment(AppModel.self) private var model
    @Environment(\.chatPalette) private var palette
    @State private var presented = false
    @State private var showHabits = false
    init(conversation: ConversationStore, initiallyPresented: Bool = false) {
        self.conversation = conversation
        _presented = State(initialValue: initiallyPresented)
    }
    private var otherTasks: [ConcurrentTask] { model.concurrentTasks.filter { $0.id != conversation.sessionId } }
    private var hasNews: Bool { model.habits.question != nil || otherTasks.contains { !$0.isRunning } }
    var body: some View {
        GlassCircleButton(systemName: "ellipsis", tint: palette.accentText, label: "Attività e opzioni della chat") { presented = true }
        .overlay(alignment: .topTrailing) {
            if hasNews { Circle().fill(palette.accentText).frame(width: 7, height: 7).padding(5).allowsHitTesting(false) }
        }
        .accessibilityValue(hasNews ? "Ci sono attività o domande da consultare" : "")
        .accessibilityIdentifier("chat.utilities")
        .sheet(isPresented: $presented) {
            NavigationStack {
                List {
                    if model.habits.question != nil {
                        Section("Abitudini") {
                            Button { showHabits = true } label: {
                                Label("Una sosta da riconoscere", systemImage: "mappin.and.ellipse")
                            }
                            Text("Puoi rispondere, rimandare o dimenticare il luogo.")
                                .font(.footnote).foregroundStyle(.secondary)
                        }
                    }
                    if model.concurrentTasks.count > 1 {
                        Section {
                            ForEach(model.concurrentTasks) { task in
                                Button { model.selectTask(task.id); presented = false } label: {
                                    HStack {
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text(task.title).lineLimit(2)
                                            Text(task.status).font(.caption).foregroundStyle(.secondary)
                                        }
                                        Spacer()
                                        if task.id == conversation.sessionId { Image(systemName: "checkmark") }
                                    }.padding(.vertical, 4)
                                }.accessibilityLabel("\(task.title). \(task.status)")
                            }
                        } header: { Text("Attività") } footer: {
                            Text("Sono conversazioni già avviate. Tocca un’attività per leggere il risultato o proseguirla.")
                        }
                    }
                    Section { MaximizeBar(conversation: conversation, palette: palette) }
                }
                .navigationTitle("Opzioni chat")
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fine") { presented = false } } }
                .sheet(isPresented: $showHabits, onDismiss: { Task { await model.habits.refresh() } }) {
                    HabitsView(store: model.habits)
                }
            }.chatAppearance(costume: palette.costume)
        }
    }
}

struct TaskInputChoiceView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.chatPalette) private var palette
    let input: PendingTaskInput
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(model.resolvingTask ? "Collego la richiesta…" : "A quale compito si riferisce?")
                        .font(.headline)
                    Spacer()
                    if model.resolvingTask { ProgressView().controlSize(.small) }
                }
                Text(input.text).font(.subheadline).foregroundStyle(palette.inkSecondary).lineLimit(3)
                ForEach(model.concurrentTasks.filter { $0.isRunning || $0.id == input.sourceId }) { task in
                    Button {
                        model.resolvePendingTask(targetId: task.id)
                    } label: { Label("Aggiungi a: \(task.title)", systemImage: "text.badge.plus") }
                        .buttonStyle(ErnieButtonStyle(fillsWidth: true))
                        .disabled(!input.attachments.isEmpty && task.isRunning)
                }
                if model.canStartParallelTask {
                    Button { model.resolvePendingTaskAsNew() } label: {
                        Label("Avvia un altro compito", systemImage: "square.stack.3d.up")
                    }.buttonStyle(ErnieButtonStyle(emphasis: .primary, fillsWidth: true))
                }
                Button { model.queuePendingTask() } label: {
                    Label("Fallo dopo il compito attuale", systemImage: "clock")
                }.buttonStyle(ErnieButtonStyle(fillsWidth: true))
                if input.attachments.isEmpty {
                    Button("Modifica il messaggio") { model.editPendingTask() }
                        .buttonStyle(ErnieButtonStyle(fillsWidth: true))
                }
            }.padding(16)
        }
        .frame(maxHeight: 300)
        .fontDesign(palette.terminal ? .monospaced : .default)
        .foregroundStyle(palette.ink)
        .background(palette.surface, in: RoundedRectangle(cornerRadius: 20))
        .padding(.horizontal, 12)
        .accessibilityElement(children: .contain)
    }
}
