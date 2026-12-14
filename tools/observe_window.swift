import AppKit
import CoreGraphics

guard CommandLine.arguments.count == 3, let pid = Int32(CommandLine.arguments[1]),
    let app = NSRunningApplication(processIdentifier: pid) else { exit(2) }
if CommandLine.arguments[2] == "close" {
    exit(app.terminate() ? 0 : 3)
}
let options: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
guard let windows = CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]] else { exit(4) }
let observed = windows.contains { window in
    (window[kCGWindowOwnerPID as String] as? Int32) == pid &&
      (window[kCGWindowLayer as String] as? Int) == 0
}
exit(observed && app.isFinishedLaunching ? 0 : 5)
