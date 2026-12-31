IMAGE_NAME = pietranera
.PHONY: test build clean
test:
	docker build --target test -t $(IMAGE_NAME):test .
build: test
	docker build --target builder -t $(IMAGE_NAME):build .
clean:
	rm -rf dist node_modules
