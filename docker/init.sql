-- CodeAtlas AI initial schema
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    github_id VARCHAR(255) UNIQUE,
    email VARCHAR(255) UNIQUE,
    name VARCHAR(255),
    avatar_url TEXT,
    access_token TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS repositories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    github_url VARCHAR(512) NOT NULL,
    owner VARCHAR(255) NOT NULL,
    repo_name VARCHAR(255) NOT NULL,
    default_branch VARCHAR(100) DEFAULT 'main',
    is_private BOOLEAN DEFAULT false,
    status VARCHAR(50) DEFAULT 'pending',
    error_message TEXT,
    stars INTEGER DEFAULT 0,
    language VARCHAR(100),
    description TEXT,
    commit_hash VARCHAR(40),
    file_count INTEGER DEFAULT 0,
    line_count INTEGER DEFAULT 0,
    last_indexed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    language VARCHAR(50),
    line_count INTEGER DEFAULT 0,
    size_bytes INTEGER DEFAULT 0,
    commit_hash VARCHAR(40),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(repository_id, file_path)
);

CREATE TABLE IF NOT EXISTS code_nodes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    file_id UUID REFERENCES files(id) ON DELETE CASCADE,
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    node_type VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    start_line INT,
    end_line INT,
    content_hash VARCHAR(64),
    vector_id UUID UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS code_edges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    source_node_id UUID REFERENCES code_nodes(id) ON DELETE CASCADE,
    target_node_id UUID REFERENCES code_nodes(id) ON DELETE CASCADE,
    edge_type VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS repo_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID UNIQUE REFERENCES repositories(id) ON DELETE CASCADE,
    language_distribution JSONB DEFAULT '{}',
    dependency_count INTEGER DEFAULT 0,
    dependencies JSONB DEFAULT '[]',
    security_issues JSONB DEFAULT '[]',
    security_score INTEGER DEFAULT 100,
    documentation_score INTEGER DEFAULT 0,
    complexity_score INTEGER DEFAULT 0,
    largest_files JSONB DEFAULT '[]',
    hotspots JSONB DEFAULT '[]',
    folder_tree JSONB DEFAULT '{}',
    git_stats JSONB DEFAULT '{}',
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    repository_id UUID REFERENCES repositories(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    mode VARCHAR(50) DEFAULT 'default',
    title VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    citations JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_repositories_status ON repositories(status);
CREATE INDEX IF NOT EXISTS idx_repositories_workspace ON repositories(workspace_id);
CREATE INDEX IF NOT EXISTS idx_files_repository ON files(repository_id);
CREATE INDEX IF NOT EXISTS idx_code_nodes_repository ON code_nodes(repository_id);
CREATE INDEX IF NOT EXISTS idx_code_nodes_file ON code_nodes(file_id);
CREATE INDEX IF NOT EXISTS idx_code_edges_repository ON code_edges(repository_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_repository ON chat_sessions(repository_id);
