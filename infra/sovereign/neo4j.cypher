CREATE CONSTRAINT atoms_entity IF NOT EXISTS FOR (n:Atoms) REQUIRE (n.scope,n.id) IS UNIQUE;
CREATE CONSTRAINT atoms_scope IF NOT EXISTS FOR (n:AtomsProjection) REQUIRE n.scope IS UNIQUE;
CREATE INDEX atoms_kind IF NOT EXISTS FOR (n:Atoms) ON (n.scope,n.kind,n.version);
CREATE INDEX atoms_label IF NOT EXISTS FOR (n:Atoms) ON (n.scope,n.label);
