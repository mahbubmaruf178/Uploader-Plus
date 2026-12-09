export const FM_STYLES = `
  /* ── Accounts Grid View ── */
  .fm-accounts-view {
    padding: 24px;
    width: 100%;
  }
  .fm-accounts-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
    padding-bottom: 20px;
    border-bottom: 1px solid rgba(30, 41, 59, 0.8);
    gap: 16px;
    flex-wrap: wrap;
  }
  .fm-accounts-title {
    font-size: 22px;
    font-weight: 800;
    color: #f8fafc;
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 6px 0;
  }
  .fm-accounts-sub {
    font-size: 13px;
    color: #94a3b8;
    margin: 0;
  }
  .fm-accounts-search-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0D1424;
    border: 1px solid #1e293b;
    border-radius: 12px;
    padding: 9px 14px;
    width: 100%;
    max-width: 320px;
    box-shadow: 0 1px 2px rgba(0,0,0,0.2);
    transition: all 0.2s;
  }
  .fm-accounts-search-bar:focus-within {
    border-color: #6366f1;
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2);
  }
  .fm-accounts-search-input {
    border: none;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: #f1f5f9;
    width: 100%;
  }
  .fm-accounts-search-input::placeholder {
    color: #64748b;
  }
  .fm-accounts-card {
    background: #0D1424;
    border: 1px solid rgba(30, 41, 59, 0.85);
    border-radius: 16px;
    overflow-x: auto;
    overflow-y: hidden;
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.4);
  }
  .fm-acc-table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
    font-size: 13px;
  }
  .fm-acc-th {
    background: rgba(15, 23, 42, 0.7);
    color: #94a3b8;
    font-weight: 700;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    padding: 14px 20px;
    border-bottom: 1px solid #1e293b;
  }
  .fm-acc-row {
    border-bottom: 1px solid rgba(30, 41, 59, 0.6);
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .fm-acc-row:hover {
    background: rgba(30, 41, 59, 0.45);
  }
  .fm-acc-row:last-child {
    border-bottom: none;
  }
  .fm-acc-td {
    padding: 16px 20px;
    vertical-align: middle;
  }
  .fm-acc-title-cell {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .fm-acc-icon {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: #1e293b;
    border: 1px solid #334155;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    flex-shrink: 0;
  }
  .fm-acc-name {
    font-weight: 700;
    color: #f1f5f9;
    font-size: 14px;
  }
  .fm-acc-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .fm-badge-doodstream {
    background: rgba(168, 85, 247, 0.12);
    color: #c084fc;
    border: 1px solid rgba(168, 85, 247, 0.28);
  }
  .fm-badge-streamtape {
    background: rgba(14, 165, 233, 0.12);
    color: #38bdf8;
    border: 1px solid rgba(14, 165, 233, 0.28);
  }
  .fm-badge-google_drive {
    background: rgba(16, 185, 129, 0.12);
    color: #34d399;
    border: 1px solid rgba(16, 185, 129, 0.28);
  }
  .fm-badge-pikpak_share {
    background: rgba(245, 158, 11, 0.12);
    color: #fbbf24;
    border: 1px solid rgba(245, 158, 11, 0.28);
  }
  .fm-badge-terabox {
    background: rgba(6, 182, 212, 0.12);
    color: #22d3ee;
    border: 1px solid rgba(6, 182, 212, 0.28);
  }
  .fm-badge-mixdrop {
    background: rgba(59, 130, 246, 0.12);
    color: #60a5fa;
    border: 1px solid rgba(59, 130, 246, 0.28);
  }
  .fm-badge-lulustream {
    background: rgba(236, 72, 153, 0.12);
    color: #f472b6;
    border: 1px solid rgba(236, 72, 153, 0.28);
  }
  .fm-badge-voe {
    background: rgba(245, 158, 11, 0.12);
    color: #fbbf24;
    border: 1px solid rgba(245, 158, 11, 0.28);
  }
  .fm-badge-onedrive {
    background: rgba(56, 189, 248, 0.12);
    color: #38bdf8;
    border: 1px solid rgba(56, 189, 248, 0.28);
  }
  .fm-badge-pikpak {
    background: rgba(99, 102, 241, 0.12);
    color: #818cf8;
    border: 1px solid rgba(99, 102, 241, 0.28);
  }
  .fm-badge-mega {
    background: rgba(244, 63, 94, 0.12);
    color: #fb7185;
    border: 1px solid rgba(244, 63, 94, 0.28);
  }
  .fm-badge-netstorage {
    background: rgba(20, 184, 166, 0.12);
    color: #2dd4bf;
    border: 1px solid rgba(20, 184, 166, 0.28);
  }
  .fm-badge-s3 {
    background: rgba(245, 158, 11, 0.12);
    color: #fbbf24;
    border: 1px solid rgba(245, 158, 11, 0.28);
  }
  .fm-badge-cloudinary {
    background: rgba(59, 130, 246, 0.12);
    color: #60a5fa;
    border: 1px solid rgba(59, 130, 246, 0.28);
  }
  .fm-badge-pcloud {
    background: rgba(6, 182, 212, 0.12);
    color: #22d3ee;
    border: 1px solid rgba(6, 182, 212, 0.28);
  }
  .fm-badge-protondrive {
    background: rgba(139, 92, 246, 0.12);
    color: #a78bfa;
    border: 1px solid rgba(139, 92, 246, 0.28);
  }
  .fm-badge-storj {
    background: rgba(14, 165, 233, 0.12);
    color: #38bdf8;
    border: 1px solid rgba(14, 165, 233, 0.28);
  }
  .fm-acc-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 16px;
    background: #4f46e5;
    color: #fff;
    border: none;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
  }
  .fm-acc-btn:hover {
    background: #6366f1;
    transform: translateX(2px);
  }

  /* ── Detail Header ── */
  .fm-detail-header {
    background: #0D1424;
    border-bottom: 1px solid #1e293b;
    padding: 12px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .fm-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #1e293b;
    border: 1px solid #334155;
    color: #e2e8f0;
    padding: 6px 14px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .fm-back-btn:hover {
    background: #334155;
    color: #fff;
  }
  .fm-account-selector {
    padding: 7px 12px;
    border-radius: 10px;
    border: 1px solid #1e293b;
    background: #090d16;
    font-size: 12px;
    font-weight: 600;
    color: #f1f5f9;
    outline: none;
    cursor: pointer;
  }
  .fm-account-selector:focus {
    border-color: #6366f1;
  }
  .fm-config-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    color: #cbd5e1;
    background: #0D1424;
    border: 1px solid #1e293b;
    padding: 4px 10px;
    border-radius: 999px;
  }
  .fm-config-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #10b981;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
  }
  .fm-account-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #090d16;
    border: 1px solid #1e293b;
    padding: 5px 12px;
    border-radius: 10px;
    font-size: 12px;
  }
  .fm-account-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #6366f1;
  }
  .fm-account-pill-label {
    color: #94a3b8;
    font-weight: 600;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .fm-account-pill-title {
    color: #f8fafc;
    font-weight: 700;
  }

  /* ── Root ── */
  .fm-root {
    background: #0B0F19;
    min-height: calc(100vh - 56px);
    font-size: 13px;
    color: #e2e8f0;
  }

  /* ── Toolbar ── */
  .fm-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    border-bottom: 1px solid #1e293b;
    background: #0D1424;
    gap: 8px;
    flex-wrap: wrap;
  }
  .fm-toolbar-left { display: flex; gap: 8px; flex-wrap: wrap; }
  .fm-tool-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    color: #e2e8f0;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 10px;
    cursor: pointer;
    transition: all .15s;
    white-space: nowrap;
  }
  .fm-tool-btn:hover { background: #334155; color: #fff; }
  .fm-tool-btn-primary {
    background: #4f46e5;
    border-color: #6366f1;
    color: #fff;
  }
  .fm-tool-btn-primary:hover {
    background: #6366f1;
    border-color: #818cf8;
  }
  .fm-tool-btn-back {
    font-weight: 700;
    color: #a5b4fc;
    border-color: rgba(99, 102, 241, 0.35);
    background: rgba(99, 102, 241, 0.12);
  }
  .fm-tool-btn-back:hover {
    background: rgba(99, 102, 241, 0.22);
    color: #e0e7ff;
  }

  /* ── Nav Bar ── */
  .fm-nav-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 20px;
    border-bottom: 1px solid #1e293b;
    background: rgba(13, 20, 36, 0.6);
    gap: 12px;
    flex-wrap: wrap;
  }

  /* ── Breadcrumbs ── */
  .fm-breadcrumbs { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; min-width: 0; }
  .fm-crumb-wrap { display: flex; align-items: center; }
  .fm-crumb-sep { color: #64748b; display: flex; align-items: center; margin: 0 2px; }
  .fm-crumb {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 600;
    color: #818cf8;
    background: transparent;
    border: none;
    cursor: pointer;
    transition: background .12s;
    text-decoration: none;
  }
  .fm-crumb:hover { background: rgba(99, 102, 241, 0.15); }
  .fm-crumb.fm-crumb-active { color: #f8fafc; cursor: default; }
  .fm-crumb.fm-crumb-active:hover { background: transparent; }

  /* ── Search ── */
  .fm-search-wrap {
    display: flex;
    align-items: center;
    gap: 7px;
    background: #090d16;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 6px 12px;
    color: #64748b;
    min-width: 180px;
    max-width: 100%;
  }
  .fm-search-wrap:focus-within {
    border-color: #6366f1;
  }
  .fm-search {
    border: none;
    outline: none;
    background: transparent;
    font-size: 12.5px;
    color: #f1f5f9;
    width: 100%;
    min-width: 120px;
  }
  .fm-search::placeholder { color: #64748b; }

  /* ── Error Bar ── */
  .fm-error-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 20px;
    background: rgba(244, 63, 94, 0.1);
    border-bottom: 1px solid rgba(244, 63, 94, 0.25);
    color: #fda4af;
    font-size: 12.5px;
    font-weight: 500;
  }
  .fm-error-retry {
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    background: rgba(244, 63, 94, 0.2);
    border: 1px solid rgba(244, 63, 94, 0.4);
    border-radius: 6px;
    color: #fecdd3;
    cursor: pointer;
  }

  /* ── Table ── */
  .fm-table-wrap { overflow-x: auto; }
  .fm-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  .fm-table thead tr {
    background: rgba(15, 23, 42, 0.75);
    border-bottom: 1px solid #1e293b;
  }
  .fm-th {
    padding: 11px 14px;
    text-align: left;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #94a3b8;
    white-space: nowrap;
    border-bottom: 1px solid #1e293b;
  }
  .fm-th-check { width: 36px; padding: 11px 12px 11px 20px; }
  .fm-th-name { width: 55%; }
  .fm-th-filter { width: 36px; padding: 11px 8px; }
  .fm-sort-btn {
    display: inline-flex;
    align-items: center;
    background: none;
    border: none;
    cursor: pointer;
    color: #64748b;
    padding: 0 0 0 3px;
    vertical-align: middle;
    transition: color .1s;
  }
  .fm-sort-btn:hover { color: #f1f5f9; }

  .fm-row {
    border-bottom: 1px solid rgba(30, 41, 59, 0.6);
    transition: background .1s;
  }
  .fm-row:hover { background: rgba(30, 41, 59, 0.4); }
  .fm-row-selected { background: rgba(99, 102, 241, 0.14) !important; }

  .fm-td { padding: 11px 14px; color: #e2e8f0; vertical-align: middle; }
  .fm-td-check { width: 36px; padding: 11px 12px 11px 20px; }
  .fm-td-name {
    display: table-cell;
    align-items: center;
    gap: 10px;
  }
  .fm-td-action { width: 36px; padding: 11px 8px; }

  /* ── Checkbox ── */
  .fm-checkbox {
    width: 14px;
    height: 14px;
    accent-color: #6366f1;
    cursor: pointer;
    border-radius: 4px;
  }

  /* ── Folder row ── */
  .fm-folder-btn {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    background: none;
    border: none;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: #a5b4fc;
    padding: 0;
    text-align: left;
    transition: color .1s;
  }
  .fm-folder-btn:hover { color: #c7d2fe; }
  .fm-folder-icon { display: flex; align-items: center; color: #818cf8; flex-shrink: 0; }

  /* ── File row ── */
  .fm-file-icon { display: inline-flex; align-items: center; color: #94a3b8; margin-right: 9px; vertical-align: middle; }
  .fm-file-name { font-weight: 500; color: #f1f5f9; vertical-align: middle; }

  /* ── Action dots button & menu ── */
  .fm-action-dots {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 6px;
    font-size: 12px;
    color: #94a3b8;
    cursor: pointer;
    letter-spacing: 1px;
    transition: all .1s;
    line-height: 1;
    padding-bottom: 3px;
  }
  .fm-action-dots:hover { background: #334155; color: #f8fafc; }

  .fm-dropdown-menu {
    position: absolute;
    right: 12px;
    top: 36px;
    background: #0D1424;
    border: 1px solid #334155;
    border-radius: 10px;
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.6);
    z-index: 20;
    width: 130px;
    display: flex;
    flex-direction: column;
    padding: 4px;
  }
  .fm-dropdown-item-danger {
    background: none;
    border: none;
    border-radius: 6px;
    text-align: left;
    padding: 8px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    color: #fb7185;
    transition: background .1s;
  }
  .fm-dropdown-item-danger:hover {
    background: rgba(244, 63, 94, 0.15);
  }

  /* ── Dash / meta cells ── */
  .fm-dash { color: #475569; font-size: 13px; }
  .fm-meta { color: #94a3b8; font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

  /* ── Skeleton ── */
  .fm-skel {
    background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
    background-size: 200% 100%;
    animation: fm-shimmer 1.4s infinite;
    border-radius: 4px;
  }
  @keyframes fm-shimmer { to { background-position: -200% 0; } }

  /* ── Empty ── */
  .fm-empty-cell { padding: 0 !important; }
  .fm-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 60px 24px;
    text-align: center;
    gap: 8px;
  }
  .fm-empty-icon { font-size: 2.5rem; }
  .fm-empty-title { font-size: 14px; font-weight: 600; color: #e2e8f0; margin: 0; }
  .fm-empty-sub { font-size: 12.5px; color: #64748b; margin: 0; }

  /* ── Pagination ── */
  .fm-pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    justify-content: space-between;
    padding: 12px 16px;
    border-top: 1px solid #1e293b;
    background: #0D1424;
  }
  .fm-page-summary {
    font-size: 12px;
    color: #94a3b8;
  }
  .fm-page-summary strong {
    color: #f8fafc;
    font-weight: 700;
  }
  .fm-page-breakdown {
    margin-left: 6px;
    font-size: 11px;
    color: #64748b;
  }
  .fm-page-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }
  .fm-page-btn {
    padding: 5px 11px;
    min-width: 32px;
    font-size: 12px;
    font-weight: 600;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 7px;
    color: #e2e8f0;
    cursor: pointer;
    transition: all .12s;
  }
  .fm-page-btn:hover:not(:disabled) { background: #334155; }
  .fm-page-btn:disabled { opacity: .4; cursor: not-allowed; }
  .fm-page-btn-active {
    background: #4f46e5 !important;
    border-color: #6366f1 !important;
    color: #ffffff !important;
  }
  .fm-page-ellipsis {
    padding: 0 4px;
    color: #64748b;
    font-size: 12px;
    user-select: none;
  }
  .fm-page-size-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .fm-page-size-select {
    padding: 4px 8px;
    border-radius: 7px;
    border: 1px solid #334155;
    background: #090d16;
    color: #f1f5f9;
    font-size: 12px;
    font-weight: 600;
    outline: none;
    cursor: pointer;
  }
  .fm-page-size-select:focus { border-color: #6366f1; }
  .fm-page-info { font-size: 12px; color: #94a3b8; }
  .fm-page-info strong { color: #f8fafc; }

  /* ── PrimeReact-Styled ContextMenu ── */
  .pr-cm-root {
    position: fixed;
    z-index: 9999;
    min-width: 220px;
    max-width: calc(100vw - 16px);
    overflow: visible;
    background: #111827;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 6px;
    box-shadow: 0 20px 38px -8px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.04);
    user-select: none;
    animation: pr-cm-pop 0.12s cubic-bezier(0.16, 1, 0.3, 1);
  }
  @keyframes pr-cm-pop {
    from { opacity: 0; transform: scale(0.96) translateY(-3px); }
    to   { opacity: 1; transform: scale(1) translateY(0); }
  }
  .pr-cm-group-label {
    padding: 6px 11px 5px;
    font-size: 12px;
    font-weight: 700;
    color: #f8fafc;
    letter-spacing: 0.1px;
  }
  .pr-cm-separator {
    height: 1px;
    background: #1e293b;
    margin: 5px -6px;
  }
  .pr-cm-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 11px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    color: #e2e8f0;
    cursor: pointer;
    transition: background 0.1s ease, color 0.1s ease;
    outline: none;
  }
  .pr-cm-item:hover,
  .pr-cm-item-focused {
    background: rgba(148, 163, 184, 0.12);
    color: #ffffff;
  }
  .pr-cm-item-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #94a3b8;
    flex-shrink: 0;
    transition: color 0.1s ease;
  }
  .pr-cm-item:hover .pr-cm-item-icon,
  .pr-cm-item-focused .pr-cm-item-icon {
    color: #cbd5e1;
  }
  .pr-cm-item-label {
    flex: 1;
    white-space: nowrap;
  }
  .pr-cm-submenu-arrow {
    display: inline-flex;
    align-items: center;
    color: #64748b;
    margin-left: 8px;
  }
  .pr-cm-item-danger {
    color: #ef4444;
  }
  .pr-cm-item-danger .pr-cm-item-icon {
    color: #ef4444;
  }
  .pr-cm-item-danger:hover,
  .pr-cm-item-danger.pr-cm-item-focused {
    background: rgba(239, 68, 68, 0.14);
    color: #f87171;
  }
  .pr-cm-item-danger:hover .pr-cm-item-icon,
  .pr-cm-item-danger.pr-cm-item-focused .pr-cm-item-icon {
    color: #f87171;
  }
  .pr-cm-item-disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }
  .pr-cm-item-disabled:hover {
    background: transparent;
    color: #e2e8f0;
  }
  .pr-cm-submenu {
    position: absolute;
    top: -6px;
    left: calc(100% + 4px);
    min-width: 215px;
    max-width: 320px;
    background: #111827;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 6px;
    box-shadow: 0 20px 38px -8px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.04);
    z-index: 10002;
    animation: pr-cm-pop 0.1s ease-out;
  }
  .pr-cm-submenu::before {
    content: "";
    position: absolute;
    top: -6px;
    bottom: -6px;
    left: -12px;
    width: 14px;
  }
  .pr-cm-submenu-left {
    left: auto;
    right: calc(100% + 4px);
  }
  .pr-cm-submenu-left::before {
    left: auto;
    right: -12px;
  }
  .pr-cm-submenu-up {
    top: auto;
    bottom: -6px;
  }
  .pr-cm-fav-badge {
    display: inline-flex;
    align-items: center;
    margin-left: 6px;
    color: #fbbf24;
    font-size: 12px;
    vertical-align: middle;
  }
  .pr-cm-toast {
    position: fixed;
    bottom: 22px;
    right: 24px;
    z-index: 10001;
    background: #1e293b;
    border: 1px solid #334155;
    color: #f8fafc;
    padding: 10px 16px;
    border-radius: 10px;
    font-size: 12.5px;
    font-weight: 600;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5);
    animation: pr-cm-pop 0.15s ease-out;
    max-width: calc(100vw - 32px);
  }

  @media (max-width: 640px) {
    .pr-cm-root {
      max-width: calc(100vw - 20px);
      max-height: 85dvh;
      overflow-y: auto;
    }
    .pr-cm-submenu {
      position: static;
      margin-top: 4px;
      margin-left: 6px;
      max-height: 220px;
      box-shadow: none;
      border: 1px solid #334155;
    }
    .pr-cm-submenu::before {
      display: none;
    }
  }

  /* ── Responsive Mobile & Tablet Adjustments ── */
  @media (max-width: 768px) {
    .fm-accounts-view {
      padding: 14px;
    }
    .fm-accounts-header {
      margin-bottom: 16px;
      padding-bottom: 14px;
    }
    .fm-accounts-title {
      font-size: 18px;
    }
    .fm-accounts-search-bar {
      max-width: 100%;
    }
    .fm-acc-th, .fm-acc-td {
      padding: 12px 12px;
    }
    .fm-detail-header, .fm-toolbar, .fm-nav-bar {
      padding: 10px 12px;
    }
    .fm-search-wrap {
      width: 100%;
      flex: 1 1 100%;
    }
    .fm-th, .fm-td {
      padding: 9px 10px;
    }
    .fm-th-check, .fm-td-check {
      padding-left: 12px;
    }
    .pr-cm-submenu {
      position: static;
      margin-top: 4px;
      margin-left: 12px;
      box-shadow: none;
      border-left: 2px solid #4f46e5;
      border-radius: 6px;
    }
    .pr-cm-item {
      flex-wrap: wrap;
    }
  }
`;
