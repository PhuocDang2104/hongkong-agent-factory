from .settings import Settings, database_url
from .adapters.clock.system import TestClock, SystemClock
from .adapters.sql.uow import SqlUnitOfWork
from .adapters.artifacts.postgres import PgArtifactStore
from .adapters.cases.postgres import PgCaseSource
from .adapters.identity.oidc import OidcIdentity
from .adapters.gateway.client import ModelClient
from .adapters.tools.registry import LocalToolRegistry
from .application.commands.start_run import StartRun
from .application.commands.decide_approval import DecideApproval
from .application.commands.add_document import AddDocument
from .application.commands.execute_step import ExecuteStep
from .application.commands.save_draft import WorkflowService
from .application.services.tool_gateway import ToolGateway


class Factory:
    def __init__(self):
        self.config = cfg = Settings()
        self.clock = TestClock() if cfg.qa else SystemClock()
        self.uow = SqlUnitOfWork(database_url(), cfg, self.clock)
        self.identity = OidcIdentity(cfg)
        self.model = ModelClient(cfg.model)
        self.store = PgArtifactStore()
        self.source = PgCaseSource()
        self.tools = ToolGateway(LocalToolRegistry(), self.clock)
        self.start = StartRun(self.source, self.clock, cfg.model)
        self.step = ExecuteStep(self.source, self.store, self.clock, cfg.model)
        self.decide = DecideApproval(self.source, self.clock, cfg.model)
        self.add_document = AddDocument(self.clock)
        self.flows = WorkflowService(cfg.model)
