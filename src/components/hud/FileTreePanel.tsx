'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';
import { formatBytes } from '@/lib/format';
import type { RepoFileApiResponse, RepoTreeNode } from '@/lib/github/types';

interface FileTreePanelProps {
  owner: string;
  repoName: string;
  defaultBranch: string;
  tree: RepoTreeNode[];
  truncated: boolean;
  loading: boolean;
}

interface HierarchyNode {
  path: string;
  name: string;
  type: 'blob' | 'tree';
  size?: number;
  children: HierarchyNode[];
}

function buildHierarchy(nodes: RepoTreeNode[]): HierarchyNode[] {
  const root: HierarchyNode[] = [];
  const map = new Map<string, HierarchyNode>();

  const sorted = [...nodes].sort((a, b) => {
    const depthA = a.path.split('/').length;
    const depthB = b.path.split('/').length;
    if (depthA !== depthB) return depthA - depthB;
    return a.path.localeCompare(b.path);
  });

  for (const item of sorted) {
    const parts = item.path.split('/');
    const node: HierarchyNode = {
      path: item.path,
      name: item.name,
      type: item.type,
      size: item.size,
      children: [],
    };
    map.set(item.path, node);

    if (parts.length === 1) {
      root.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = map.get(parentPath);
      if (parent) {
        parent.children.push(node);
      } else {
        root.push(node);
      }
    }
  }

  const sortNodes = (list: HierarchyNode[]) => {
    list.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'tree' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const child of list) {
      if (child.children.length > 0) sortNodes(child.children);
    }
  };

  sortNodes(root);
  return root;
}

function getFileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json') || lower.endsWith('.yaml') || lower.endsWith('.yml') || lower.endsWith('.toml')) {
    return <FileJson className="h-3.5 w-3.5 shrink-0 text-amber-300/85" />;
  }
  if (
    lower.endsWith('.ts') ||
    lower.endsWith('.tsx') ||
    lower.endsWith('.js') ||
    lower.endsWith('.jsx') ||
    lower.endsWith('.py') ||
    lower.endsWith('.go') ||
    lower.endsWith('.rs') ||
    lower.endsWith('.css') ||
    lower.endsWith('.html') ||
    lower.endsWith('.sql') ||
    lower.endsWith('.sh')
  ) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-300/90" />;
  }
  return <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
}

export function FileTreePanel({
  owner,
  repoName,
  defaultBranch,
  tree,
  truncated,
  loading,
}: FileTreePanelProps) {
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [fileData, setFileData] = useState<RepoFileApiResponse | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Reset state when switching repository
  useEffect(() => {
    setFilter('');
    setActiveFilePath(null);
    setFileData(null);
    setFileError(null);
    // Auto-expand first top-level folder if present
    const firstDir = tree.find((node) => node.type === 'tree' && !node.path.includes('/'));
    setExpanded(firstDir ? new Set([firstDir.path]) : new Set());
  }, [owner, repoName, tree]);

  const hierarchy = useMemo(() => buildHierarchy(tree), [tree]);

  const filteredFlat = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return null;
    return tree.filter((item) => item.type === 'blob' && item.path.toLowerCase().includes(q)).slice(0, 80);
  }, [tree, filter]);

  const fileCount = useMemo(() => tree.filter((n) => n.type === 'blob').length, [tree]);
  const dirCount = useMemo(() => tree.filter((n) => n.type === 'tree').length, [tree]);

  function toggleDir(path: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  async function openFile(path: string) {
    setActiveFilePath(path);
    setFileLoading(true);
    setFileError(null);
    setFileData(null);

    try {
      const url = `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/file?path=${encodeURIComponent(path)}&ref=${encodeURIComponent(defaultBranch)}`;
      const res = await fetch(url);
      const data = (await res.json()) as RepoFileApiResponse & { error?: string };
      if (!res.ok) {
        setFileError(data.error || `HTTP ${res.status}`);
      } else {
        setFileData(data);
      }
    } catch {
      setFileError('Unable to retrieve file content.');
    } finally {
      setFileLoading(false);
    }
  }

  function renderTreeNodes(nodes: HierarchyNode[], depth = 0) {
    return nodes.map((node) => {
      const isDir = node.type === 'tree';
      const isOpen = expanded.has(node.path);
      const isSelected = activeFilePath === node.path;

      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => (isDir ? toggleDir(node.path) : void openFile(node.path))}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className={`group flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm py-1 pr-2 text-left font-hud-mono text-xs transition ${
              isSelected
                ? 'bg-cyan-500/20 text-cyan-100 shadow-[inset_2px_0_0_#00e5ff]'
                : 'text-slate-300 hover:bg-cyan-500/10 hover:text-cyan-100'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {isDir ? (
                <>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-cyan-500/70" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  ) : (
                    <Folder className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                  )}
                </>
              ) : (
                <>
                  <span className="w-3.5 shrink-0" />
                  {getFileIcon(node.name)}
                </>
              )}
              <span className="truncate">{node.name}</span>
            </span>
            {!isDir && node.size !== undefined && (
              <span className="shrink-0 text-[10px] text-slate-500 group-hover:text-cyan-400/80">
                {formatBytes(node.size)}
              </span>
            )}
          </button>

          {isDir && isOpen && node.children.length > 0 && (
            <div>{renderTreeNodes(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  }

  return (
    <div className="hud-panel hud-corners relative flex h-full min-h-0 flex-col overflow-hidden rounded-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-cyan-400" />
          <h3 className="font-hud-display text-[11px] font-semibold tracking-[0.18em] text-cyan-100 uppercase">
            Files
          </h3>
        </div>
        <span className="font-hud-mono truncate text-[10px] text-cyan-400/80"
          title={`${fileCount} files · ${dirCount} directories`}>
          {fileCount} files · {dirCount} dirs
        </span>
      </div>

      {/* Filter input */}
      <div className="border-b border-cyan-500/15 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-cyan-500/70" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter files"
            aria-label="Search repository files"
            className="font-hud-mono w-full rounded-sm border border-cyan-500/25 bg-[#020a15]/85 py-1 pr-2 pl-8 text-xs text-cyan-100 placeholder-cyan-800 outline-none focus:border-cyan-400/60"
          />
        </div>
        {truncated && (
          <p className="mt-1 font-hud-mono text-[10px] text-amber-300/80">
            Tree truncated by GitHub API (large repository).
          </p>
        )}
      </div>

      {/* Tree Content */}
      <div className="hud-scroll flex-1 overflow-y-auto p-2">
        {loading && tree.length === 0 ? (
          <div className="space-y-1.5 p-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-5 animate-pulse rounded-sm bg-cyan-950/35"
                style={{ width: `${65 + ((i * 11) % 30)}%` }}
              />
            ))}
          </div>
        ) : tree.length === 0 ? (
          <div className="p-4 text-center font-hud-mono text-xs text-slate-400">
            No files detected on default branch <span className="text-cyan-300">{defaultBranch}</span>.
          </div>
        ) : filteredFlat ? (
          filteredFlat.length === 0 ? (
            <div className="p-4 text-center font-hud-mono text-xs text-slate-400">
              No files matching &ldquo;{filter}&rdquo;.
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredFlat.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => void openFile(item.path)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1 text-left font-hud-mono text-xs transition ${
                    activeFilePath === item.path
                      ? 'bg-cyan-500/20 text-cyan-100'
                      : 'text-slate-300 hover:bg-cyan-500/10 hover:text-cyan-100'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {getFileIcon(item.name)}
                    <span className="truncate">{item.path}</span>
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-500">
                    {formatBytes(item.size)}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : (
          renderTreeNodes(hierarchy)
        )}
      </div>

      {/* Inline File Preview Drawer */}
      {activeFilePath && (
        <div className="absolute inset-0 z-20 flex flex-col bg-[#020914]/97 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 border-b border-cyan-400/30 bg-cyan-950/35 px-3 py-2 font-hud-mono text-xs">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-cyan-100">{activeFilePath}</p>
              {fileData && (
                <p className="text-[10px] text-cyan-400/75">{formatBytes(fileData.size)}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {fileData?.htmlUrl && (
                <a
                  href={fileData.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm border border-cyan-500/35 bg-cyan-500/10 p-1 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100"
                  title="Open on GitHub"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setActiveFilePath(null)}
                className="cursor-pointer rounded-sm border border-cyan-500/35 bg-cyan-500/10 p-1 text-cyan-300 hover:border-cyan-300 hover:text-cyan-100"
                aria-label="Close file preview"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="hud-scroll flex-1 overflow-auto p-3 font-hud-mono text-[11px] leading-relaxed">
            {fileLoading ? (
              <div className="flex h-full items-center justify-center text-cyan-300">
                DECODING SOURCE STREAM...
              </div>
            ) : fileError ? (
              <div className="rounded-sm border border-red-500/40 bg-red-950/30 p-3 text-red-200">
                {fileError}
              </div>
            ) : fileData?.binary ? (
              <div className="text-slate-400">Binary asset — preview disabled in HUD terminal.</div>
            ) : fileData?.truncated ? (
              <div className="text-amber-300">
                File exceeds 180 KB inline preview limit. Use the GitHub link above to inspect.
              </div>
            ) : (
              <pre className="m-0 whitespace-pre text-cyan-100/95">
                {fileData?.content ?? ''}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
