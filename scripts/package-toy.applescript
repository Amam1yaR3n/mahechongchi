-- Keep existing Finder aliases to 马赫冲驰打包.app working.
on run
    set projectDir to do shell script "/usr/bin/dirname " & quoted form of (POSIX path of (path to me))
    do shell script "/usr/bin/open " & quoted form of (projectDir & "/马赫冲驰调试器.app")
end run
