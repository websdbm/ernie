import Foundation
import SwiftUI
import Testing
import UIKit
import Vision
@testable import Ernie

@MainActor @Suite(.serialized) struct ConcurrentTaskTests {
    private let credentials = Credentials(serverURL: URL(string: "https://example.invalid")!, apiKey: "test-only")

    private func withModel(kind: String = "ask", resolver: ((TaskIntentRequest) async throws -> TaskIntentDecision)? = nil,
                           _ body: @MainActor (AppModel, TranscriptStore) async throws -> Void) async throws {
        let name = "tasks-" + UUID().uuidString
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        let defaults = try #require(UserDefaults(suiteName: name))
        let transcript = TranscriptStore(directory: directory, defaults: defaults)
        let speaker = Speaker(), inbox = InboxStore()
        var settings = LocalSettings(); settings.voiceOutput = false
        let store = ConversationStore(credentials: credentials, speaker: speaker, inbox: inbox, settings: settings,
                                      transcript: transcript, deviceContext: { nil })
        let task = ConcurrentTask(conversation: store, speaker: speaker, voice: VoiceController(conversation: store, speaker: speaker))
        let model = AppModel(testTasks: [task], credentials: credentials, transcript: transcript, resolver: resolver ?? { request in
            .init(kind: kind, targetId: kind == "steer" ? request.tasks.first?.id : nil, confidence: 1, sharedResources: false)
        })
        defer {
            for task in model.concurrentTasks { task.conversation.disconnect(); task.voice.cancelListening() }
            transcript.clearAll()
            PendingTaskInput.clearSaved()
            defaults.removePersistentDomain(forName: name)
        }
        try await body(model, transcript)
    }

    private func waitForResolution(_ model: AppModel) async {
        for _ in 0..<1000 { if !model.resolvingTask { return }; await Task.yield() }
        #expect(!model.resolvingTask)
    }

    @Test func chatConTastieraConservaSpazioSenzaPannelliFissi() async throws {
        try await withModel { model, _ in
            let first = try #require(model.conversation)
            first.send("Prima attività", inputMode: "text")
            first.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")), sessionId: first.sessionId,
                              correlationId: try #require(first.activeCorrelationId), seq: 1))
            model.newConversation()
            let current = try #require(model.conversation)
            current.send("Seconda attività", inputMode: "text")
            let request = try #require(current.activeCorrelationId)
            current.apply(.init(payload: .assistantTextCompleted(.init(text: "La conversazione rimane leggibile anche mentre scrivi.")), sessionId: current.sessionId, correlationId: request, seq: 1))
            current.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")), sessionId: current.sessionId, correlationId: request, seq: 2))
            current.selectModel(.init(provider: "anthropic", modelId: "synthetic-model", effort: "high"))
            let habits = HabitsClient(credentials: credentials, transport: { request in
                let state = #"{"revision":1,"epoch":"11111111-1111-4111-8111-111111111111","skillEnabled":true,"collecting":true,"aiAllowed":false,"enabledAt":"2020-01-01T08:00:00Z","retentionDays":30,"policyVersion":1,"policy":"Fixture","visits":[],"places":[{"id":"place","latitude":45,"longitude":12,"label":"Luogo da conoscere","purpose":"","frequency":"unknown","excluded":false}],"patterns":[]}"#
                let body = request.url!.path.hasSuffix("/question") ? #"{"question":{"placeId":"place","title":"Una sosta","question":"Che luogo è?"}}"# : state
                return (Data(body.utf8), HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
            })
            await model.habits.testActivate(client: habits, queue: nil)
            defer { model.habits.deactivate() }
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let previous = scene.windows.first(where: \.isKeyWindow)
            let oldCostume = UserDefaults.standard.object(forKey: BearCostume.preferenceKey)
            let oldSeen = UserDefaults.standard.object(forKey: "ernie.changelog.lastSeenBuild")
            Changelog.markSeen()
            defer {
                previous?.makeKeyAndVisible()
                UserDefaults.standard.set(oldCostume, forKey: BearCostume.preferenceKey)
                UserDefaults.standard.set(oldSeen, forKey: "ernie.changelog.lastSeenBuild")
            }
            func descendants(_ view: UIView) -> [UIView] { [view] + view.subviews.flatMap { descendants($0) } }
            for (name, costume, scheme, type): (String, BearCostume, ColorScheme, DynamicTypeSize) in [("light", .base, .light, .large), ("dark", .base, .dark, .large), ("borg", .borg, .dark, .large), ("large", .base, .light, .accessibility2)] {
                UserDefaults.standard.set(costume.rawValue, forKey: BearCostume.preferenceKey)
                let host = UIHostingController(rootView: ChatView().environment(model).environment(\.colorScheme, scheme).environment(\.dynamicTypeSize, type))
                let window = UIWindow(windowScene: scene)
                window.rootViewController = host; window.makeKeyAndVisible()
                defer { window.isHidden = true }
                try await Task.sleep(for: .milliseconds(500))
                let editor = try #require(descendants(host.view).compactMap { $0 as? UITextView }.first)
                #expect(editor.becomeFirstResponder())
                try await Task.sleep(for: .milliseconds(450))
                host.view.layoutIfNeeded()
                let scrolls = descendants(host.view).compactMap { $0 as? UIScrollView }
                    .filter { !($0 is UITextView) && $0.bounds.height > 80 && $0.bounds.width > 200 }
                let viewport = try #require(scrolls.max { $0.bounds.height < $1.bounds.height })
                // On an iPhone the composer and keyboard must leave a usable message viewport.
                #expect(viewport.bounds.height > 200)
                let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
                let path = FileManager.default.temporaryDirectory.appendingPathComponent("ernie-chat-space-\(name).png")
                try #require(image.pngData()).write(to: path)
                print("CHAT_SPACE_SNAPSHOT: \(path.path) viewport=\(viewport.bounds.height)")
                editor.resignFirstResponder()
            }
            let options = UIHostingController(rootView: ChatUtilitiesButton(conversation: current, initiallyPresented: true)
                .environment(model).chatAppearance(costume: .borg))
            let window = UIWindow(windowScene: scene)
            window.rootViewController = options; window.makeKeyAndVisible()
            defer { window.isHidden = true }
            try await Task.sleep(for: .milliseconds(500))
            let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) }
            let ocr = VNRecognizeTextRequest(); ocr.recognitionLanguages = ["it-IT"]; ocr.recognitionLevel = .accurate
            try VNImageRequestHandler(cgImage: try #require(image.cgImage), options: [:]).perform([ocr])
            let text = (ocr.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ").lowercased()
            #expect(text.contains("opzioni chat"))
            #expect(text.contains("attività"))
            try #require(image.pngData()).write(to: FileManager.default.temporaryDirectory.appendingPathComponent("ernie-chat-options-borg.png"))
        }
    }

    @Test func rettificaNonRiproponePromemoriaGiaVisibiliEMostraUnaSchedaDopoClear() async throws {
        try await withModel { model, transcript in
            let store = try #require(model.conversation)
            let aliases = UserDefaults.standard.object(forKey: "reminders.replaced")
            defer { model.reminders.clear(); UserDefaults.standard.set(aliases, forKey: "reminders.replaced") }
            let a = ReminderItem(id: "original", text: "Prova", at: "2099-01-01T10:40:00Z", status: "scheduled", location: "Primo luogo")
            let b = ReminderItem(id: "other", text: "Altro", at: "2099-01-02T10:40:00Z", status: "scheduled", location: "Altro luogo")
            var editedInWidget = a; editedInWidget.id = "widget-replacement"; editedInWidget.at = "2099-01-01T10:00:00Z"
            let reply = try JSONSerialization.data(withJSONObject: ["reminder": JSONSerialization.jsonObject(with: JSONEncoder().encode(editedInWidget))])
            let api = ApiClient(credentials: credentials, transport: { request in
                (reply, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
            })
            model.reminders.configure(api: api)
            @MainActor func send(_ value: RemindersBlock, correlation: String, sequence: Int) {
                store.apply(.init(payload: .assistantBlock(.init(blockId: "block-\(sequence)", block: .reminders(value))), sessionId: store.sessionId, correlationId: correlation, seq: sequence))
            }
            send(.init(title: "Appuntamento", reminders: [a]), correlation: "first", sequence: 1)
            send(.init(title: "Appuntamento", reminders: [b]), correlation: "second", sequence: 2)
            let originalCount = store.items.count
            #expect(await model.reminders.update(a, text: nil, at: ReminderStore.date(editedInWidget.at)))
            var moved = editedInWidget; moved.id = "replacement"; moved.location = "Via Esempio 4, Padova"
            send(.init(title: "Aggiornato", reminders: [moved], replacesId: editedInWidget.id), correlation: "edit", sequence: 3)
            #expect(store.items.count == originalCount)
            #expect(model.reminders.item(a.id)?.id == moved.id)
            #expect(model.reminders.item(b.id)?.location == b.location)
            let saved = try #require(transcript.load(store.sessionId))
            #expect(saved.items.map(\.id) == store.items.map(\.id))
            let savedBlocks = saved.items.compactMap { if case .message(let m) = $0 { return m.blocks }; return nil }
            let liveBlocks = store.items.compactMap { if case .message(let m) = $0 { return m.blocks }; return nil }
            #expect(savedBlocks == liveBlocks)
            store.clearVisibleHistory()
            #expect(store.visibleItems.isEmpty)
            moved.location = "Via Esempio 8, Padova"
            send(.init(title: "Aggiornato", reminders: [moved], replacesId: moved.id), correlation: "after-clear", sequence: 4)
            #expect(store.visibleItems.count == 1)
            send(.init(title: "I tuoi promemoria", reminders: [moved,b]), correlation: "explicit-list", sequence: 5)
            #expect(store.visibleItems.count == 2)
        }
    }

    @Test func nuovoCompitoHaSessioneERispostaIndipendenti() async throws {
        try await withModel(kind: "new") { model, transcript in
            let first = try #require(model.conversation)
            first.send("Controlla il sito", inputMode: "text")
            let request = try #require(first.activeCorrelationId)
            first.send("Che tempo farà domani?", inputMode: "text")
            await waitForResolution(model)
            let second = try #require(model.conversation)
            #expect(model.concurrentTasks.count == 2 && first !== second)
            #expect(first.sessionId != second.sessionId && first.activeCorrelationId == request)
            #expect(second.activeCorrelationId != nil)
            #expect(first.items.count == 1 && second.items.count == 1)
            #expect(!first.isForeground && second.isForeground)
            let event = AgentEvent(payload: .assistantTextCompleted(.init(text: "Risultato sito")),
                                   sessionId: first.sessionId, correlationId: request, seq: 1)
            first.apply(event); second.apply(event)
            #expect(first.items.count == 2 && second.items.count == 1)
            let completed = AgentEvent(payload: .assistantCompleted(.init(finishReason: "stop")),
                                       sessionId: first.sessionId, correlationId: request, seq: 2)
            first.apply(completed); second.apply(completed)
            #expect(first.activeCorrelationId == nil && second.activeCorrelationId != nil)
            #expect(transcript.load(first.sessionId)?.items.count == 2)
            model.selectTask(first.sessionId)
            #expect(model.conversation === first && first.isForeground && !second.isForeground)
        }
    }

    @Test func precisazioneRestaNelloStessoCompitoEAmbiguitaNonParte() async throws {
        try await withModel { model, _ in
            let first = try #require(model.conversation)
            first.send("Prepara una cena", inputMode: "text")
            first.send("Siamo in quattro", inputMode: "text")
            await waitForResolution(model)
            #expect(model.pendingTaskInput?.text == "Siamo in quattro")
            #expect(first.items.count == 1 && model.concurrentTasks.count == 1)
            model.resolvePendingTask(targetId: first.sessionId)
            #expect(model.pendingTaskInput == nil && model.conversation === first)
            #expect(first.items.count == 2 && first.queuedCount == 1) // Offline fallback, same thread.
        }
    }

    @Test func alMassimoTreCompitiENessunMessaggioPersoQuandoPieno() async throws {
        try await withModel(kind: "new") { model, _ in
            model.conversation?.send("Primo compito", inputMode: "text")
            model.conversation?.send("Secondo compito", inputMode: "text")
            await waitForResolution(model)
            model.conversation?.send("Terzo compito", inputMode: "text")
            await waitForResolution(model)
            #expect(model.concurrentTasks.count == 3 && !model.canStartParallelTask)
            model.conversation?.send("Quarto compito", inputMode: "text")
            await waitForResolution(model)
            #expect(model.pendingTaskInput?.text == "Quarto compito")
            #expect(model.concurrentTasks.count == 3)
            model.queuePendingTask()
            #expect(model.pendingTaskInput == nil && model.conversation?.queuedCount == 1)
        }
    }

    @Test func diarioEArchivioNonEntranoNelRisolutoreDuranteUnCompito() async throws {
        try await withModel { model, _ in
            let store = try #require(model.conversation)
            store.send("Controlla il sito", inputMode: "text")
            store.send("Nella chat con Giorgio cosa abbiamo deciso?", inputMode: "text")
            #expect(store.chatArchiveReference != nil && model.pendingTaskInput == nil)
            store.send("apri diario", inputMode: "text")
            #expect(store.diaryLaunch != nil && model.pendingTaskInput == nil && store.items.count == 1)
        }
    }

    @Test func inputVocaleConservaCompitoMentreStopLoAnnulla() async throws {
        try await withModel { model, _ in
            let store = try #require(model.conversation)
            store.send("Prepara una cena", inputMode: "text")
            let original = try #require(store.activeCorrelationId)
            store.prepareForSpokenInput()
            #expect(store.activeCorrelationId == original)
            store.send("Siamo in quattro", inputMode: "voice")
            await waitForResolution(model)
            #expect(model.pendingTaskInput?.inputMode == "voice" && store.activeCorrelationId == original)
            model.queuePendingTask()
            store.bargeIn()
            // Cancellation is acknowledged by the server (offline fallback takes three seconds).
            store.apply(.init(payload: .assistantCancelled(.init(reason: "user")),
                              sessionId: store.sessionId, correlationId: original, seq: 1))
            #expect(store.activeCorrelationId != original)
        }
    }

    @Test func decisioneInRitardoNonSiApplicaAlTurnoSuccessivo() async throws {
        var complete: CheckedContinuation<TaskIntentDecision, Never>?
        try await withModel(resolver: { _ in await withCheckedContinuation { complete = $0 } }) { model, _ in
            let store = try #require(model.conversation)
            store.send("Piano cena", inputMode: "text")
            let first = try #require(store.activeCorrelationId)
            store.send("Siamo in quattro", inputMode: "text")
            for _ in 0..<1000 { if complete != nil { break }; await Task.yield() }
            store.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")), sessionId: store.sessionId, correlationId: first, seq: 1))
            store.send("Controlla il sito", inputMode: "text")
            let second = try #require(store.activeCorrelationId)
            complete?.resume(returning: .init(kind: "steer", targetId: store.sessionId, confidence: 1, sharedResources: false))
            await waitForResolution(model)
            #expect(first != second && store.activeCorrelationId == second)
            #expect(model.pendingTaskInput?.text == "Siamo in quattro")
            #expect(store.queuedCount == 0)
            model.editPendingTask()
        }
    }

    @Test func richiestaInAttesaProteggeLaConversazioneDiOrigine() async throws {
        try await withModel { model, _ in
            let first = try #require(model.conversation)
            first.send("Piano cena", inputMode: "text")
            model.newConversation(); model.conversation?.send("Controlla sito", inputMode: "text")
            model.newConversation(); model.conversation?.send("Cerca un libro", inputMode: "text")
            model.selectTask(first.sessionId)
            first.send("Senza latticini", inputMode: "text")
            await waitForResolution(model)
            let request = try #require(first.activeCorrelationId)
            first.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")), sessionId: first.sessionId, correlationId: request, seq: 1))
            #expect(!model.canStartParallelTask)
            model.newConversation()
            #expect(model.concurrentTasks.contains { $0.conversation === first })
            model.queuePendingTask()
            #expect(first.activeTaskTitle == "Senza latticini")
        }
    }

    @Test func avvisiGlobaliArrivanoSoloAllaConversazioneVisibile() async throws {
        try await withModel { model, _ in
            let first = try #require(model.conversation)
            first.send("Piano cena", inputMode: "text")
            model.newConversation()
            let second = try #require(model.conversation)
            let card = NotificationCard(.init(id: "notice", kind: "test", title: "Avviso", body: "Prova", createdAt: "2026-11-09T08:00:00Z"))
            model.inbox.onCards?([card])
            #expect(!first.items.contains { $0.id == "n:notice" })
            #expect(second.items.contains { $0.id == "n:notice" })
        }
    }

    @Test func sceltaRichiedeCertezzaEUnIDDelCatalogo() {
        let candidates = [TaskIntentRequest.Candidate(id: "a", title: "Cena")]
        #expect(TaskIntentDecision(kind: "steer", targetId: "foreign", confidence: 1, sharedResources: false).destination(in: candidates) == nil)
        #expect(!TaskIntentDecision(kind: "new", targetId: nil, confidence: 0.8, sharedResources: false).isIndependent)
        #expect(!TaskIntentDecision(kind: "new", targetId: nil, confidence: 1, sharedResources: true).isIndependent)
        #expect(TaskIntentDecision(kind: "steer", targetId: "a", confidence: 1, sharedResources: false).destination(in: candidates) == "a")
    }

    @Test func cronologiaProteggeCompitiAttiviENonRicreaQuelliEliminati() async throws {
        try await withModel { model, transcript in
            let first = try #require(model.conversation)
            first.send("Piano cena", inputMode: "text")
            let request = try #require(first.activeCorrelationId)
            model.newConversation()
            #expect(!model.canDeleteConversation(first.sessionId))
            #expect(!model.deleteConversation(first.sessionId))
            first.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")),
                              sessionId: first.sessionId, correlationId: request, seq: 1))
            #expect(model.deleteConversation(first.sessionId))
            first.apply(.init(payload: .assistantCompleted(.init(finishReason: "stop")),
                              sessionId: first.sessionId, correlationId: request, seq: 2))
            #expect(transcript.load(first.sessionId) == nil)
            #expect(!model.concurrentTasks.contains { $0.id == first.sessionId })
        }
    }

    @Test func anteprimaSceltaFraCompitiConservaIlMessaggio() async throws {
        try await withModel { model, _ in
            model.conversation?.send("Organizza la cena", inputMode: "text")
            model.newConversation()
            model.conversation?.send("Controlla il sito", inputMode: "text")
            model.conversation?.send("Aggiungi anche questo dettaglio", inputMode: "text")
            await waitForResolution(model)
            let pending = try #require(model.pendingTaskInput)
            let current = try #require(model.conversation)
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("ernie-task-style")
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let previous = scene.windows.first(where: \.isKeyWindow)
            defer { previous?.makeKeyAndVisible() }
            for (name, costume): (String, BearCostume) in [("light", .base), ("borg", .borg)] {
                let palette = ChatPalette(costume: costume)
                let content = VStack(spacing: 16) {
                    ChatUtilitiesButton(conversation: current)
                    TaskInputChoiceView(input: pending)
                    Spacer(minLength: 0)
                }.padding(.vertical, 16).frame(width: 390).background(palette.ground)
                    .environment(model).environment(\.chatPalette, palette)
                    .environment(\.colorScheme, costume == .borg ? .dark : .light)
                let host = UIHostingController(rootView: content)
                let window = UIWindow(windowScene: scene)
                window.frame = CGRect(x: 0, y: 0, width: 390, height: 600)
                window.rootViewController = host; window.makeKeyAndVisible()
                try await Task.sleep(for: .milliseconds(200))
                host.view.layoutIfNeeded()
                let image = UIGraphicsImageRenderer(bounds: host.view.bounds).image { _ in
                    #expect(host.view.drawHierarchy(in: host.view.bounds, afterScreenUpdates: true))
                }
                #expect(image.size.width == 390)
                let destination = folder.appendingPathComponent("\(name).png")
                try #require(image.pngData()).write(to: destination)
                print("TASK_STYLE_SNAPSHOT: \(destination.path)")
                window.isHidden = true
            }
            #expect(model.pendingTaskInput?.text == pending.text)
        }
    }

    @Test func salvataggiInBackgroundMantengonoOrdineENonRisorgonoDopoEliminazione() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let transcript = TranscriptStore(directory: directory)
        defer { transcript.clearAll() }
        for i in 0..<100 {
            transcript.saveInBackground(.init(sessionId: "test", lastSeq: i, items: [], updatedAt: .now))
        }
        #expect(transcript.load("test")?.lastSeq == 99)
        transcript.saveInBackground(.init(sessionId: "test", lastSeq: 100, items: [], updatedAt: .now))
        transcript.clearAll()
        #expect(transcript.load("test") == nil && transcript.list().isEmpty)
    }
}
