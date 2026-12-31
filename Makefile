.DEFAULT_GOAL := help
.PHONY: help hk-preflight hk-sync hk-verify hk-deploy hk-smoke hk-evidence hk-release hk-rollback demo contracts lint test e2e logs down smoke
help:
	@echo "Read docs/runbooks/hk.md. Start with make hk-preflight."
hk-preflight hk-sync hk-verify hk-deploy hk-smoke hk-evidence hk-release:
	bash scripts/vnpt-remote $(patsubst hk-%,%,$@)
hk-rollback:
	bash scripts/vnpt-remote rollback "$$RELEASE"
demo contracts lint test e2e logs down smoke:
	bash scripts/vm $@
