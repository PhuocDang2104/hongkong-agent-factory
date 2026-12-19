\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(178093);
CREATE TABLE IF NOT EXISTS studio (
  id smallint PRIMARY KEY CHECK (id = 1),
  project text NOT NULL,
  started timestamptz NOT NULL DEFAULT clock_timestamp(),
  duration integer NOT NULL CHECK (duration = 240)
);
CREATE TABLE IF NOT EXISTS departments (
  id text PRIMARY KEY, name text UNIQUE NOT NULL, responsibility text NOT NULL, ordinal int UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS agents (
  id text PRIMARY KEY, name text UNIQUE NOT NULL, role text UNIQUE NOT NULL,
  room text NOT NULL REFERENCES departments, ordinal int UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id text PRIMARY KEY, agent text UNIQUE NOT NULL REFERENCES agents, title text NOT NULL, artifact text NOT NULL,
  detail text NOT NULL, begins int NOT NULL, finishes int NOT NULL, CHECK (0 <= begins AND begins < finishes AND finishes <= 240)
);
INSERT INTO studio(id,project,duration) VALUES (1,'Purchase requests',240)
ON CONFLICT (id) DO UPDATE SET project=excluded.project;
INSERT INTO departments VALUES
('product','Product & Business','Understand the user need, define the business problem and agree on scope and acceptance criteria.',1),
('architecture','Solution Architecture','Review infrastructure, select reusable tools and design the workflow and integrations.',2),
('engineering','Software Engineering','Assemble reusable modules and develop the interface, data model and features.',3),
('quality','Quality & Risk','Check functionality, security, access rights and compliance with business policies.',4),
('operations','Platform Operations','Package, deploy, monitor, version and maintain tools on enterprise infrastructure.',5)
ON CONFLICT (id) DO UPDATE SET name=excluded.name,responsibility=excluded.responsibility,ordinal=excluded.ordinal;
INSERT INTO agents VALUES
('iris','Iris','Business Analyst','product',1),
('ava','Ava','Project Manager','product',2),
('owen','Owen','Architect','architecture',3),
('atlas','Atlas','Orchestrator','architecture',4),
('mia','Mia','UI/UX Designer','engineering',5),
('kai','Kai','Developer','engineering',6),
('nova','Nova','AI Engineer','engineering',7),
('theo','Theo','QA Engineer','quality',8),
('zara','Zara','Security Engineer','quality',9),
('jude','Jude','DevOps Engineer','operations',10)
ON CONFLICT (id) DO UPDATE SET name=excluded.name,role=excluded.role,room=excluded.room,ordinal=excluded.ordinal;
INSERT INTO tasks VALUES
('at-101','iris','Map purchase requests','Brief','Buyers need one place to record a request, its owner, vendor and amount.',0,17),
('at-102','ava','Define acceptance criteria','Scope','Each request needs a name. Users can find and update requests and export the filtered list.',10,32),
('at-103','owen','Design the request schema','Schema','Model the request fields and validate numeric amounts. Keep the tool independent of external services.',32,48),
('at-104','atlas','Select reusable modules','Modules','Connect a record editor, local storage, filters, totals and CSV export.',39,64),
('at-105','mia','Design the intake form','Layout','Arrange labels, totals and the request form for narrow and wide screens.',64,102),
('at-106','kai','Implement the request list','Interface','Support adding, editing, filtering and removing purchase requests.',75,136),
('at-107','nova','Configure search and totals','Search','Search across request fields and recalculate totals for matching rows.',89,148),
('at-108','theo','Test the purchase workflow','Checks','Exercise create, search, status updates and export with synthetic requests.',148,181),
('at-109','zara','Check data boundaries','Review','Check that the downloaded tool requires no network and that its definition contains no chat data.',159,200),
('at-110','jude','Package the offline app','Release','Prepare a single HTML file for use in a modern browser.',200,225)
ON CONFLICT (id) DO UPDATE SET agent=excluded.agent,title=excluded.title,artifact=excluded.artifact,detail=excluded.detail,begins=excluded.begins,finishes=excluded.finishes;
CREATE OR REPLACE VIEW publication AS SELECT 1 AS schema_version, project,
extract(epoch FROM started)::double precision AS started, extract(epoch FROM clock_timestamp())::double precision AS now, duration,
(SELECT jsonb_agg(to_jsonb(d)-'ordinal' ORDER BY ordinal) FROM departments d) AS rooms,
(SELECT jsonb_agg(to_jsonb(a)-'ordinal' ORDER BY ordinal) FROM agents a) AS agents,
(SELECT jsonb_agg(jsonb_build_object('id',id,'agent',agent,'title',title,'artifact',artifact,'detail',detail,'start',begins,'end',finishes) ORDER BY begins) FROM tasks) AS tasks
FROM studio;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE studio FROM PUBLIC;
GRANT CONNECT ON DATABASE studio TO studio_reader;
GRANT USAGE ON SCHEMA public TO studio_reader;
GRANT SELECT ON publication TO studio_reader;
ALTER ROLE studio_reader SET default_transaction_read_only = on;
ALTER ROLE studio_reader SET statement_timeout = '3s';
COMMIT;
