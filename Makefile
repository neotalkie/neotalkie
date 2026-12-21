.DEFAULT_GOAL := help
export SERIAL
.PHONY: help setup android-setup build android-build test android-test sdk-test ui-generate check-public install
help:
	@echo 'NeoTalkie: make setup | build | test | install SERIAL=...'
	@echo 'UI: make ui-generate'
setup:
	npm --prefix packages/voice-over-lan-sdk ci --ignore-scripts
android-setup:
	python3 android/scripts/setup.py
build: android-build
android-build:
	python3 android/scripts/build.py
test: android-test sdk-test check-public
android-test:
	python3 android/scripts/test.py
sdk-test:
	npm --prefix packages/voice-over-lan-sdk test
ui-generate:
	npm --prefix tools run ui:generate
check-public:
	python3 tools/scripts/check-public.py
install:
	@test -n "$$SERIAL" || (echo 'SERIAL is required'; exit 1)
	python3 android/scripts/device.py --serial "$$SERIAL" install
