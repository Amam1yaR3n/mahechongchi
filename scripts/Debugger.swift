import SwiftUI
import AppKit

private let root = Bundle.main.bundleURL.deletingLastPathComponent()
private let script = root.appendingPathComponent("scripts/package-toy.mjs")
private let rates = [1, 12, 24]

struct ToolError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

func runTool(_ arguments: [String]) throws -> String {
    let home = FileManager.default.homeDirectoryForCurrentUser.path
    let paths = ["/opt/homebrew/bin/node", "/usr/local/bin/node",
                 "/Applications/ChatGPT.app/Contents/Resources/node",
                 "/Applications/Codex.app/Contents/Resources/node",
                 home + "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"]
    guard FileManager.default.fileExists(atPath: script.path) else {
        throw ToolError(message: "请把应用放在马赫冲驰项目根目录。")
    }
    guard let node = paths.first(where: FileManager.default.isExecutableFile) else {
        throw ToolError(message: "找不到 Node.js，请安装 Node.js 20 或更高版本。")
    }
    let task = Process()
    task.executableURL = URL(fileURLWithPath: node)
    task.currentDirectoryURL = root
    task.arguments = [script.path] + arguments
    let output = Pipe()
    task.standardOutput = output
    task.standardError = output
    try task.run()
    let data = output.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    let text = String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    if task.terminationStatus != 0 { throw ToolError(message: text) }
    return text.components(separatedBy: "\n").last ?? ""
}

struct Panel: View {
    @State private var debug = false
    @State private var speed = 1
    @State private var era = 0
    @State private var stats = true
    @State private var epochs = ["现代"]
    @State private var iteration = ""
    @State private var suggested = "01"
    @State private var status = ""
    @State private var failure = ""
    @State private var busy = false
    @State private var publishing = false

    var variant: ToyBuild { debug ? .debug(speed: speed, era: era, stats: stats) : .release }
    var options: [String] { variant.options }
    var number: String {
        let value = iteration.trimmingCharacters(in: .whitespaces)
        if value.isEmpty { return suggested }
        guard let n = Int(value), n > 0, value.allSatisfy({ $0.isNumber }) else { return "?" }
        return n < 10 ? "0\(n)" : String(n)
    }
    var filename: String {
        let date = DateFormatter()
        date.locale = Locale(identifier: "en_US_POSIX")
        date.dateFormat = "MMdd"
        return "run_\(date.string(from: Date()))_\(number)" + (debug ? "_debug.zip" : ".zip")
    }
    func refresh() {
        do {
            suggested = try runTool(options + ["--next"])
            iteration = suggested
        } catch { failure = error.localizedDescription }
    }
    func openFolder() {
        let directory = root.appendingPathComponent(debug ? "releases/debug" : "releases")
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            NSWorkspace.shared.open(directory)
        } catch { failure = error.localizedDescription }
    }
    func perform(preview: Bool) {
        let args = options + (preview ? ["--preview"] : ["--", iteration])
        busy = true
        status = "正在构建" + (debug ? "调试版…" : "发售版…")
        DispatchQueue.global(qos: .userInitiated).async {
            let result = Result { try runTool(args) }
            DispatchQueue.main.async {
                busy = false
                switch result {
                case .success(let path):
                    let url = URL(fileURLWithPath: path)
                    if preview {
                        status = "已生成" + (debug ? "调试版" : "发售版") + "预览"
                        if !NSWorkspace.shared.open(url) {
                            NSWorkspace.shared.activateFileViewerSelecting([url])
                        }
                    } else {
                        status = "已生成 " + url.lastPathComponent
                        NSWorkspace.shared.activateFileViewerSelecting([url])
                        refresh()
                    }
                case .failure(let error):
                    status = ""
                    failure = String(error.localizedDescription.prefix(600))
                }
            }
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Image(systemName: debug ? "ladybug.fill" : "shippingbox.fill")
                    .font(.system(size: 27)).foregroundStyle(debug ? Color.orange : Color.accentColor)
                    .frame(width: 38)
                VStack(alignment: .leading, spacing: 4) {
                    Text(debug ? "调试版" : "发售版").font(.title2.bold())
                    Text(debug ? "成就仅本次有效，调试包单独保存。" : "从现代开始，固定 1×，使用正式存档。")
                        .foregroundStyle(.secondary).font(.callout)
                }
                Spacer()
                Toggle("调试功能", isOn: $debug).toggleStyle(.switch)
                    .onChange(of: debug) { _ in status = ""; refresh() }
            }
            GroupBox {
                VStack(spacing: 12) {
                    HStack {
                        Text("初始进度速度")
                        Spacer()
                        Picker("初始进度速度", selection: debug ? $speed : .constant(1)) {
                            ForEach(rates, id: \.self) { Text("\($0)×").tag($0) }
                        }.labelsHidden().pickerStyle(.segmented).frame(width: 216)
                    }
                    Divider()
                    HStack {
                        Text("起始时代")
                        Spacer()
                        Picker("起始时代", selection: debug ? $era : .constant(0)) {
                            ForEach(epochs.indices, id: \.self) { Text(epochs[$0]).tag($0) }
                        }.labelsHidden().frame(width: 216)
                    }
                    Divider()
                    HStack {
                        Text("显示帧率、分辨率和坐标")
                        Spacer()
                        Toggle("显示性能数据", isOn: debug ? $stats : .constant(false)).labelsHidden().toggleStyle(.switch)
                    }
                }.padding(10)
            }.disabled(!debug).opacity(debug ? 1 : 0.72)
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text("今日迭代次数")
                    TextField(suggested, text: $iteration).frame(width: 72).multilineTextAlignment(.center)
                    Button("自动续号") { refresh() }
                    Spacer()
                    Button { openFolder() } label: {
                        Label("打开目录", systemImage: "folder")
                    }.buttonStyle(.link)
                }
                Text((debug ? "releases/debug/" : "releases/") + filename)
                    .font(.system(.body, design: .monospaced)).foregroundStyle(.secondary).textSelection(.enabled)
            }
            HStack {
                Label("哔哩哔哩 Toy", systemImage: "paperplane.fill").fontWeight(.medium)
                Spacer()
                Button(debug ? "调试版送审…" : "发布送审…") { publishing = true }
                    .disabled(number == "?")
            }
            Divider()
            HStack {
                if busy { ProgressView().controlSize(.small) }
                Text(status).font(.caption).lineLimit(1).minimumScaleFactor(0.8).foregroundStyle(.secondary)
                Spacer()
                Button("启动预览") { perform(preview: true) }
                Button(debug ? "打包调试版" : "打包发售版") { perform(preview: false) }
                    .keyboardShortcut(.defaultAction).disabled(number == "?")
            }.controlSize(.large)
        }
        .padding(22).frame(width: 510).disabled(busy)
        .sheet(isPresented: $publishing, onDismiss: refresh) {
            ToyPublishView(number: number, variant: variant, eraName: epochs[era])
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
            refresh()
        }
        .onAppear {
            do {
                let names = try runTool(["--epochs"])
                epochs = names.components(separatedBy: ",")
                refresh()
            } catch { failure = error.localizedDescription }
        }
        .alert("马赫冲驰调试器", isPresented: Binding(get: { !failure.isEmpty }, set: { if !$0 { failure = "" } })) {
            Button("好", role: .cancel) {}
        } message: { Text(failure) }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main struct DebuggerApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var delegate
    var body: some Scene {
        Window("马赫冲驰 · 游戏调试器", id: "main") { Panel() }
            .windowResizability(.contentSize)
    }
}
