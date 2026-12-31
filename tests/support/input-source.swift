// Macの入力方法を、Mac標準の日本語入力（ローマ字入力のひらがな）に切り替える。
import Carbon
import Foundation

let target = "com.apple.inputmethod.Kotoeri.RomajiTyping"
let mode = target + ".Japanese"

func identifier(_ source: TISInputSource) -> String {
	let pointer = TISGetInputSourceProperty(source, kTISPropertyInputSourceID)!
	return Unmanaged<CFString>.fromOpaque(pointer).takeUnretainedValue() as String
}

func find(_ id: String, installed: Bool) -> TISInputSource? {
	let list = TISCreateInputSourceList(nil, installed).takeRetainedValue() as! [TISInputSource]
	return list.first { identifier($0) == id }
}

for id in [target, mode] {
	if let source = find(id, installed: true) { TISEnableInputSource(source) }
}
Thread.sleep(forTimeInterval: 1)
if let source = find(mode, installed: false) { TISSelectInputSource(source) }
Thread.sleep(forTimeInterval: 1)

let current = identifier(TISCopyCurrentKeyboardInputSource().takeRetainedValue())
print(current)
exit(current == mode ? 0 : 1)
