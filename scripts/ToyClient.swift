import Foundation
import CryptoKit

struct ToyError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

struct ToyWork: Identifiable {
    let id: String
    let title: String
    let status: String
    let visibility: String
    let url: String
}

struct ToyAccount {
    let uid: String
    let name: String
    let works: [ToyWork]
}

// The same variant drives local previews, packaging and Toy review.
enum ToyBuild {
    case release
    case debug(speed: Int, era: Int, stats: Bool)

    var isDebug: Bool {
        if case .debug = self { return true }
        return false
    }
    var name: String { isDebug ? "调试版" : "发售版" }
    var lastIDKey: String { isDebug ? "lastDebugToyID" : "lastToyID" }
    var options: [String] {
        switch self {
        case .release: return []
        case let .debug(speed, era, stats): return ["--debug=\(speed),\(era),\(stats ? 1 : 0)"]
        }
    }
    func accepts(_ zip: URL) -> Bool {
        let directory = zip.deletingLastPathComponent()
        let suffix = isDebug ? "_debug" : ""
        guard zip.lastPathComponent.range(of: "^run_[0-9]{4}_[0-9]+\(suffix)[.]zip$", options: .regularExpression) != nil else {
            return false
        }
        if isDebug {
            return directory.lastPathComponent == "debug" && directory.deletingLastPathComponent().lastPathComponent == "releases"
        }
        return directory.lastPathComponent == "releases"
    }
}

enum ToyTarget {
    case update(ToyWork)
    case create(title: String, slug: String, isPublic: Bool, poster: URL?)

    func command(zip: URL) throws -> [String] {
        switch self {
        case .update(let work):
            return ["update", work.id, zip.path]
        case .create(let title, let slug, let isPublic, let poster):
            guard !title.isEmpty, slug.range(of: "^[a-zA-Z0-9_-]{1,64}$", options: .regularExpression) != nil else {
                throw ToyError("请填写作品名和地址。地址限 1–64 个英文字母、数字、下划线或连字符。")
            }
            var args = ["create", zip.path, "--title=" + title, "--slug=" + slug, "--category", "GAME",
                        "--visibility", isPublic ? "public" : "link-only"]
            if let poster { args += ["--poster", poster.path] }
            return args
        }
    }
}

struct ToyReceipt {
    let id: String
    let status: String
}

private func digest(_ url: URL) throws -> SHA256.Digest {
    guard try url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink == false else {
        throw ToyError("请使用原始文件，不支持符号链接。")
    }
    return SHA256.hash(data: try Data(contentsOf: url))
}

final class ToyPreview {
    let url: URL
    let zip: URL
    fileprivate let arguments: [String]
    fileprivate let uid: String
    fileprivate let hashes: [URL: SHA256.Digest]
    fileprivate var consumed = false
    fileprivate init(url: URL, zip: URL, arguments: [String], uid: String, hashes: [URL: SHA256.Digest]) {
        self.url = url
        self.zip = zip
        self.arguments = arguments
        self.uid = uid
        self.hashes = hashes
    }
}

struct ToyClient {
    typealias Object = [String: Any]
    let invoke: ([String]) throws -> Object
    init(invoke: @escaping ([String]) throws -> Object = ToyClient.command) {
        self.invoke = invoke
    }

    static func command(_ args: [String]) throws -> Object {
        let cli = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".local/bin/toy")
        guard FileManager.default.isExecutableFile(atPath: cli.path) else {
            throw ToyError("未找到官方 Toy CLI，请按 README 安装到 ~/.local/bin/toy。")
        }
        let login = args == ["login"]
        let task = Process()
        task.executableURL = cli
        task.arguments = login ? args : args + ["--json"]
        task.standardInput = FileHandle.nullDevice
        let output = Pipe()
        task.standardOutput = output
        task.standardError = output
        try task.run()
        let timeout = DispatchWorkItem { if task.isRunning { task.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + (login ? 240 : 120), execute: timeout)
        defer { timeout.cancel() }
        let data = output.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        let lines = String(decoding: data, as: UTF8.self).split(separator: "\n")
        guard task.terminationStatus == 0 else {
            if login { throw ToyError("授权没有完成，请重新登录并在浏览器中确认。") }
            let detail = lines.last.map { String($0.prefix(280)) } ?? "请求超时或网络中断"
            throw ToyError(detail)
        }
        if login { return [:] }
        if let object = try? JSONSerialization.jsonObject(with: data) as? Object { return object }
        // The CLI may print an upgrade reminder alongside its JSON output.
        for line in lines.reversed() {
            if let object = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? Object { return object }
        }
        throw ToyError("未收到可识别的 Toy 回执，请在 B 站确认状态。")
    }

    private func id(_ value: Any?) throws -> String {
        let raw = value as? String ?? (value as? NSNumber)?.stringValue ?? ""
        guard let n = UInt64(raw), n > 0 else { throw ToyError("B 站返回的账号或作品 ID 无效。") }
        return String(n)
    }

    func account(login: Bool = false) throws -> ToyAccount {
        if login { _ = try invoke(["login"]) }
        let user = try invoke(["whoami"])
        let uid = try id(user["uid"])
        var works: [ToyWork] = []
        for page in 1...100 {
            let reply = try invoke(["mylist", "--page", String(page), "--size", "50"])
            guard let items = reply["list"] as? [Object] ?? (reply["list"] is NSNull ? [] : nil) else {
                throw ToyError("无法读取作品列表，请刷新。")
            }
            for item in items {
                let itemID = try id(item["id"])
                works.append(ToyWork(id: itemID, title: item["title"] as? String ?? itemID,
                                     status: item["status"] as? String ?? "",
                                     visibility: item["visibility"] as? String ?? "",
                                     url: item["url"] as? String ?? ""))
            }
            if items.isEmpty || works.count >= (reply["total"] as? Int ?? Int.max) ||
                (reply["total"] == nil && items.count < (reply["ps"] as? Int ?? 50)) { break }
        }
        return ToyAccount(uid: uid, name: user["name"] as? String ?? uid, works: works)
    }

    private func checkUser(_ uid: String) throws {
        guard try id(invoke(["whoami"])["uid"]) == uid else {
            throw ToyError("登录账号已变化，请刷新并重新选择作品。")
        }
    }

    func prepare(account: ToyAccount, target: ToyTarget, variant: ToyBuild, number: String,
                 build: ([String]) throws -> URL) throws -> ToyPreview {
        try checkUser(account.uid)
        if case .update(let work) = target {
            guard account.works.contains(where: { $0.id == work.id }) else { throw ToyError("请重新选择本人作品。") }
        }
        let zip = try build(variant.options + ["--", number])
        guard variant.accepts(zip) else {
            throw ToyError("生成的压缩包与所选的\(variant.name)不匹配，请重新打包。")
        }
        let args = try target.command(zip: zip)
        var hashes = [zip: try digest(zip)]
        if case .create(_, _, _, let poster?) = target { hashes[poster] = try digest(poster) }
        let result = try invoke(args)
        guard let link = result["preview_url"] as? String, let url = URL(string: link),
              url.scheme == "https", let host = url.host?.lowercased(),
              host == "bilibili.com" || host.hasSuffix(".bilibili.com") else {
            throw ToyError("没有收到有效的 B 站预览链接，未送审。")
        }
        return ToyPreview(url: url, zip: zip, arguments: args, uid: account.uid, hashes: hashes)
    }

    func submit(_ preview: ToyPreview) throws -> ToyReceipt {
        guard !preview.consumed else { throw ToyError("这次预览已使用，请先检查审核状态。") }
        preview.consumed = true
        try checkUser(preview.uid)
        for (file, hash) in preview.hashes {
            guard (try? digest(file)) == hash else { throw ToyError("游戏包或封面已变化，请重新生成预览。") }
        }
        do {
            let result = try invoke(preview.arguments + ["--yes"])
            let workID = try id(result["id"])
            guard let status = result["status"] as? String, !status.isEmpty,
                  preview.arguments[0] != "update" || preview.arguments[1] == workID else {
                throw ToyError("审核回执不完整。")
            }
            return ToyReceipt(id: workID, status: status)
        } catch {
            throw ToyError("未能确认送审结果，请先在 B 站核对审核记录，避免重复提交。\n" + error.localizedDescription)
        }
    }
}
