from factory.domain.policy import Grant, Policy
from factory.domain.errors import require


def grant(row):
    return Grant(**{k: row[k] for k in Grant.__annotations__})


def access(db, actor, action, now, lock=False):
    if lock:
        db.lock_access(actor)
    member = db.find("memberships", actor=actor, active=True)
    require(member, "ACCESS_REVOKED")
    policy = Policy(actor, member["role"], tuple(grant(g) for g in db.rows("grants", principal=actor)))
    policy.evaluate("read", now)
    policy.evaluate(action, now)
    return policy
