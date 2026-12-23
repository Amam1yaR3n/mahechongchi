// swiftc scripts/ToyClient.swift tests/ToyClientTests.swift -o /tmp/toy-tests && /tmp/toy-tests
import Foundation

@main struct ToyClientTests {
    static func mustFail(_ test: () throws -> Void) {
        do { try test(); fatalError("Unexpected submission") } catch {}
    }

    static func main() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let releases = root.appendingPathComponent("releases")
        try FileManager.default.createDirectory(at: releases, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }
        let zip = releases.appendingPathComponent("run_1215_03.zip")
        let cover = root.appendingPathComponent("预览.jpg")
        try Data("game".utf8).write(to: zip)
        try Data("cover".utf8).write(to: cover)
        var commands: [[String]] = []
        var uid = 10
        var failSubmit = false
        var preview = "https://www.bilibili.com/toy/preview/demo/index.html"
        let client = ToyClient { args in
            switch args[0] {
            case "whoami": return ["uid": uid, "name": "tester"]
            case "mylist": return ["list": [["id": 42, "title": "马赫冲驰", "status": "published"]], "total": 1]
            case "update", "create":
                commands.append(args)
                if args.last == "--yes" {
                    if failSubmit { throw ToyError("断网") }
                    return ["id": 42, "status": "reviewing"]
                }
                return ["preview_url": preview]
            default: fatalError("Unexpected command")
            }
        }
        let account = try client.account()
        let update = ToyTarget.update(account.works[0])
        let create = ToyTarget.create(title: "马赫冲驰", slug: "run-test", isPublic: false, poster: cover)
        func prepare(_ target: ToyTarget) throws -> ToyPreview {
            try client.prepare(account: account, target: target, variant: .release, number: "03") { args in
                precondition(args == ["--", "03"])
                return zip
            }
        }
        let existing = try prepare(update)
        precondition(commands == [["update", "42", zip.path]])
        let received = try client.submit(existing)
        precondition(received.status == "reviewing" && received.id == "42")
        precondition(commands.last == commands[0] + ["--yes"])
        mustFail { _ = try client.submit(existing) }
        let fresh = try prepare(create)
        precondition(commands.last == ["create", zip.path, "--title=马赫冲驰", "--slug=run-test", "--category", "GAME",
                                       "--visibility", "link-only", "--poster", cover.path])
        _ = try client.submit(fresh)
        let changed = try prepare(create)
        try Data("new cover".utf8).write(to: cover)
        mustFail { _ = try client.submit(changed) }
        let changedFile = try prepare(update)
        try Data("other".utf8).write(to: zip)
        mustFail { _ = try client.submit(changedFile) }
        let otherUser = try prepare(update)
        uid = 11
        mustFail { _ = try client.submit(otherUser) }
        uid = 10
        let debug = ToyBuild.debug(speed: 12, era: 4, stats: false)
        let directory = releases.appendingPathComponent("debug")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let debugZip = directory.appendingPathComponent("run_1216_07_debug.zip")
        try Data("debug".utf8).write(to: debugZip)
        precondition(debug.lastIDKey != ToyBuild.release.lastIDKey)
        precondition(!debug.accepts(releases.appendingPathComponent(debugZip.lastPathComponent)))
        precondition(!debug.accepts(directory.appendingPathComponent(zip.lastPathComponent)))
        let prior = commands.count
        mustFail {
            _ = try client.prepare(account: account, target: update, variant: .release, number: "07") { _ in debugZip }
        }
        mustFail {
            _ = try client.prepare(account: account, target: update, variant: debug, number: "07") { _ in zip }
        }
        precondition(commands.count == prior)
        for target in [create, update] {
            let item = try client.prepare(account: account, target: target, variant: debug, number: "07") { args in
                precondition(args == ["--debug=12,4,0", "--", "07"])
                return debugZip
            }
            let args = try target.command(zip: debugZip)
            precondition(commands.last == args && !args.contains("--yes"))
            let result = try client.submit(item)
            precondition(result.status == "reviewing" && commands.last == args + ["--yes"])
            mustFail { _ = try client.submit(item) }
        }
        let tampered = try client.prepare(account: account, target: update, variant: debug, number: "07") { _ in debugZip }
        try Data("changed debug build".utf8).write(to: debugZip)
        mustFail { _ = try client.submit(tampered) }
        failSubmit = true
        let uncertain = try prepare(update)
        mustFail { _ = try client.submit(uncertain) }
        mustFail { _ = try client.submit(uncertain) }
        preview = "https://notbilibili.com/preview"
        mustFail { _ = try prepare(update) }
        precondition(commands.filter { $0.last == "--yes" }.count == 5)
        print("Toy release/debug create, update, variant checks, integrity, account binding and one-time submission passed")
    }
}
