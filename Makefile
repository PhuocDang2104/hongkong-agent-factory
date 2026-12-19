.DEFAULT_GOAL := help
.PHONY: help vnpt-preflight vnpt-sync vnpt-verify vnpt-deploy vnpt-smoke vnpt-evidence vnpt-release vnpt-rollback demo contracts lint test e2e logs down smoke
help:
	@echo "Read docs/runbooks/vnpt.md. Start with make vnpt-preflight."
vnpt-preflight vnpt-sync vnpt-verify vnpt-deploy vnpt-smoke vnpt-evidence vnpt-release:
	bash scripts/vnpt-remote $(patsubst vnpt-%,%,$@)
vnpt-rollback:
	bash scripts/vnpt-remote rollback "$$RELEASE"
demo contracts lint test e2e logs down smoke:
	bash scripts/vm $@
