#!/usr/bin/env bash
# いちばん新しいiOSのiPhoneシミュレータを起動する。途中で止まることがあるので、6分待ってだめなら起動し直す。
set -u

ID=$(xcrun simctl list devices available | awk '/^-- iOS/ { found = "" } /iPhone/ && !found { match($0, /[0-9A-F-]{36}/); found = substr($0, RSTART, 36); id = found } END { print id }')
for attempt in 1 2 3; do
	xcrun simctl boot "$ID"
	xcrun simctl bootstatus "$ID" > /dev/null &
	waiting=$!
	for _ in $(seq 1 72); do
		if ! kill -0 "$waiting" 2> /dev/null; then
			echo "起動しました（${attempt}回目）"
			exit 0
		fi
		sleep 5
	done
	kill "$waiting"
	xcrun simctl shutdown "$ID"
done
exit 1
