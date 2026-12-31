#!/usr/bin/env bash
# 起動したばかりのAndroidエミュレータを、日本語にしてテストできる状態にする。
set -uo pipefail

booted() {
	until [ "$(adb shell getprop sys.boot_completed 2> /dev/null)" = 1 ]; do sleep 2; done
}
# 起動した直後は失敗することがあるので、できるまで繰り返す
retry() {
	until "$@" > /dev/null 2>&1; do sleep 2; done
}
is_root() {
	adb root
	adb wait-for-device
	[ "$(adb shell whoami)" = root ]
}

booted
retry is_root
adb shell 'setprop persist.sys.locale ja-JP; stop; sleep 3; setprop sys.boot_completed 0; start'
sleep 10
booted
retry adb shell pm path com.android.chrome

# 動きを速くし、「応答していません」の画面がテストの邪魔をしないようにする
retry adb shell settings put global window_animation_scale 0
retry adb shell settings put global transition_animation_scale 0
retry adb shell settings put global hide_error_dialogs 1
# 画面のキーボードを必ず出す
retry adb shell settings put secure show_ime_with_hard_keyboard 1
sleep 20
adb shell getprop persist.sys.locale
