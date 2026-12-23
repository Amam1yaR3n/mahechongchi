import SwiftUI
import AppKit

struct ToyPublishView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage private var lastID: String
    private let variant: ToyBuild
    private let eraName: String
    @State private var account: ToyAccount?
    @State private var targetID = ""
    @State private var title: String
    @State private var slug: String
    @State private var isPublic = false
    @State private var includePoster = false
    @State private var progress = ""
    @State private var problem = ""
    @State private var pending: ToyPreview?
    @State private var receipt: ToyReceipt?
    @State private var iteration: String
    private let client = ToyClient()
    private let poster = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("预览.jpg")

    init(number: String, variant: ToyBuild, eraName: String) {
        self.variant = variant
        self.eraName = eraName
        _lastID = AppStorage(wrappedValue: "", variant.lastIDKey)
        _title = State(initialValue: variant.isDebug ? "马赫冲驰（测试版）" : "马赫冲驰")
        _slug = State(initialValue: variant.isDebug ? "mahechongchi-test" : "mahechongchi")
        _iteration = State(initialValue: number)
    }

    private var selected: ToyWork? { account?.works.first { $0.id == targetID } }
    private var creating: Bool { targetID == "new" }
    private var target: ToyTarget? {
        if let work = selected { return .update(work) }
        let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard creating, !name.isEmpty, slug.range(of: "^[A-Za-z0-9_-]{1,64}$", options: .regularExpression) != nil else { return nil }
        return .create(title: name, slug: slug, isPublic: isPublic, poster: includePoster ? poster : nil)
    }

    private func run<T>(_ message: String, _ work: @escaping () throws -> T, then: @escaping (T) -> Void) {
        guard progress.isEmpty else { return }
        problem = ""
        progress = message
        DispatchQueue.global(qos: .userInitiated).async {
            let result = Result { try work() }
            DispatchQueue.main.async {
                progress = ""
                switch result {
                case .success(let value): then(value)
                case .failure(let error):
                    let detail = error.localizedDescription
                    problem = account == nil && detail.contains("尚未登录") ? "" : detail
                }
            }
        }
    }

    private func refresh(login: Bool = false) {
        targetID = ""
        account = nil
        receipt = nil
        run(login ? "请在浏览器中完成 B 站授权…" : "正在读取我的 Toy…", {
            try client.account(login: login)
        }) { result in
            account = result
            if result.works.contains(where: { $0.id == lastID }) { targetID = lastID }
        }
    }

    private func prepare() {
        guard let account, let target, pending == nil else { return }
        let number = iteration
        run("正在构建\(variant.name)并上传至 B 站预览…", {
            try client.prepare(account: account, target: target, variant: variant, number: number) { args in
                let zip = try runTool(args)
                DispatchQueue.main.async { iteration = (try? runTool(variant.options + ["--next"])) ?? "" }
                return URL(fileURLWithPath: zip)
            }
        }) { item in
            pending = item
            NSWorkspace.shared.open(item.url)
        }
    }

    private func submit() {
        guard let item = pending, progress.isEmpty else { return }
        pending = nil
        run("正在提交审核，请勿重复操作…", { try client.submit(item) }) { result in
            receipt = result
            lastID = result.id
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 15) {
            HStack {
                Label("哔哩哔哩 Toy", systemImage: "paperplane.fill").font(.title2.bold())
                Spacer()
                Button("关闭") { dismiss() }.keyboardShortcut(.cancelAction)
            }
            if case let .debug(speed, _, stats) = variant {
                VStack(alignment: .leading, spacing: 4) {
                    Label("调试版 · \(speed)× · \(eraName) · 性能显示\(stats ? "开" : "关")", systemImage: "ladybug.fill")
                        .fontWeight(.medium).foregroundStyle(.orange)
                    Text("玩家可切换倍速和时代，成就仅本次有效。").font(.callout)
                }
            }
            if let receipt {
                Label("已收到送审回执", systemImage: "checkmark.circle.fill").font(.headline)
                Text("Toy ID  \(receipt.id)    ·    平台状态  \(receipt.status)").textSelection(.enabled)
                Text("送审后请等待平台审核。").foregroundStyle(.secondary)
            } else if let account {
                HStack {
                    Text(account.name).fontWeight(.medium)
                    Text("UID \(account.uid)").foregroundStyle(.secondary)
                    Spacer()
                    if pending == nil { Button("刷新作品") { refresh() } }
                }
                if let item = pending {
                    GroupBox {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(creating ? "新建 · \(title)" : "更新 · \(selected?.title ?? "")（ID \(targetID)）").font(.headline)
                            if creating { Text("/toy/\(slug)/ · 游戏 · " + (isPublic ? "公开" : "仅链接可见")) }
                            else {
                                Text("沿用线上地址、封面和可见性，仅更新游戏资源。")
                                if variant.isDebug { Text("审核通过后，该作品将更新为调试版。").foregroundStyle(.orange) }
                            }
                            Text(item.zip.lastPathComponent).font(.body.monospaced())
                            Link("重新打开 B 站预览", destination: item.url)
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(8)
                    }
                    Text("请先检查预览。点击送审后，审核通过的版本将按上述设置发布。").font(.callout)
                    HStack {
                        Button("放弃本次预览") { pending = nil }
                        Spacer()
                        Button(variant.isDebug ? "已检查预览，提交调试版" : "已检查预览，提交审核") { submit() }.buttonStyle(.borderedProminent)
                    }
                } else if progress.isEmpty {
                    Picker("发布目标", selection: $targetID) {
                        Text("请选择已有作品或首次发布").tag("")
                        ForEach(account.works) { work in
                            Text("\(work.title) · \(work.id)").tag(work.id)
                        }
                        Divider()
                        Text("首次发布 · 新建 Toy").tag("new")
                    }
                    if let work = selected {
                        Text([work.url, work.status, work.visibility].filter { !$0.isEmpty }.joined(separator: "  ·  "))
                            .font(.callout).textSelection(.enabled)
                        Text("只更新游戏资源，保留原名称、地址、封面和可见性。").foregroundStyle(.secondary)
                    } else if creating {
                        TextField("作品名称", text: $title)
                        HStack {
                            Text("bilibili.com/toy/")
                            TextField("英文、数字、下划线或连字符", text: $slug)
                        }
                        Text("地址发布后无法更改，长度为 1–64 个字符。分类为游戏。").font(.caption).foregroundStyle(.secondary)
                        Picker("可见性", selection: $isPublic) {
                            Text("仅链接可见").tag(false)
                            Text("公开").tag(true)
                        }.pickerStyle(.segmented)
                        if isPublic { Text("公开发布可能同时发布一条 B 站动态。").foregroundStyle(.orange) }
                        if FileManager.default.fileExists(atPath: poster.path) {
                            HStack {
                                Toggle("使用项目中的「预览.jpg」作封面", isOn: $includePoster)
                                Button("查看") { NSWorkspace.shared.open(poster) }.buttonStyle(.link)
                            }
                        }
                    }
                    HStack {
                        Text("\(variant.name) · 今日第 \(iteration) 次").font(.callout).foregroundStyle(.secondary)
                        Spacer()
                        Button("打包并上传预览") { prepare() }.disabled(target == nil).buttonStyle(.borderedProminent)
                    }
                }
            } else if progress.isEmpty {
                Text("通过官方 Toy CLI 在浏览器授权，登录后可选择作品。")
                HStack {
                    Button("登录 B 站") { refresh(login: true) }.buttonStyle(.borderedProminent)
                    Button("重新检测") { refresh() }
                }
            }
            if !progress.isEmpty {
                HStack { ProgressView().controlSize(.small); Text(progress) }
            }
            if !problem.isEmpty {
                Text(problem).font(.callout).foregroundStyle(.red).textSelection(.enabled)
            }
            Divider()
            Link("打开 B 站 Toy 发布平台", destination: URL(string: "https://www.bilibili.com/toy/publish")!)
        }
        .padding(22).frame(width: 500).fixedSize(horizontal: false, vertical: true)
        .disabled(!progress.isEmpty).interactiveDismissDisabled(!progress.isEmpty)
        .onAppear { refresh() }
    }
}
