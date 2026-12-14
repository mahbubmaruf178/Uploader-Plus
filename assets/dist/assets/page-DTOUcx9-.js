import{f as v,s as Re,t as s,v as kt,c as y,b as pe,e as r,q as lt,k as wt,S as C,i as t,F as Ie,m as Ne,g as Ve,r as gn,h as rt,o as on}from"./vendor-solid-CXvCTU3Q.js";import{I as Y,h as D,k as yn,e as yt,l as wn,m as nn,E as an}from"./index-DcawYPDZ.js";import{a as Mt,b as _t,f as dn,l as kn,c as Wt,d as Sn,e as Cn,s as Tn}from"./signals-B21pACIB.js";const Fn=`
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
`;function ct(e){const l=typeof e=="string"?parseFloat(e):e;if(!l||l===0)return"—";const c=1024,_=["B","KB","MB","GB","TB"],h=Math.floor(Math.log(l)/Math.log(c));return parseFloat((l/Math.pow(c,h)).toFixed(2))+" "+_[h]}function ln(e){const l=Number(e);if(!l||l<=0||!Number.isFinite(l))return"";const c=["B/s","KB/s","MB/s","GB/s","TB/s"];let _=0,h=l;for(;h>=1024&&_<c.length-1;)h/=1024,_++;return`${h.toFixed(_===0?0:2)} ${c[_]}`}function zn(e){if(!e||!Number.isFinite(e)||e<=0)return"—";const l=Math.floor(e),c=Math.floor(l/3600),_=Math.floor(l%3600/60),h=l%60;return c>0?`${c}h ${_}m`:_>0?`${_}m ${h}s`:`${h}s`}function rn(e){if(!e)return"—";const l=new Date(e);return Number.isNaN(l.getTime())?String(e):l.toLocaleDateString(void 0,{year:"numeric",month:"short",day:"numeric"})}function Dn(e){if(e==null||e==="")return"—";if(typeof e=="number")return!Number.isFinite(e)||e<=0?"—":rn(e<1e12?e*1e3:e);const l=String(e).trim();if(!l)return"—";if(/^\d+$/.test(l)){const c=Number(l);if(Number.isFinite(c)&&c>0)return rn(c<1e12?c*1e3:c)}return l}const Mn=new Set(["doodstream","dood","voe","lulustream","mixdrop","terabox","ftp","mega","netstorage"]),In=new Set(["doodstream","dood","voe","lulustream","mixdrop","terabox","ftp"]);function Nn(e){const l=(e||"").toLowerCase().trim();return!!l&&!Mn.has(l)}function Ln(e){const l=(e||"").toLowerCase().trim();return!!l&&!In.has(l)}const mn="up_vfm_favorites_v1";function jn(){try{const e=localStorage.getItem(mn);return e?new Set(JSON.parse(e)):new Set}catch{return new Set}}function Pn(e){try{const l=Array.from(e||[]);localStorage.setItem(mn,JSON.stringify(l))}catch{}}function Ce(e){return e?e.name||e.title||e.file_title||e.filecode||e.code||"Untitled":""}function me(e){if(!e)return"";if(e._type==="folder"){const l=e.fld_id!==void 0&&e.fld_id!==null&&e.fld_id!==""?e.fld_id:e.id!==void 0&&e.id!==null&&e.id!==""?e.id:e.code;return String(l||"")}return String(e.file_code||e.filecode||e.id||e.code||"")}function nt(e,l){if(!l||l._type==="folder")return"";const c=T=>typeof T=="string"&&/^https?:\/\//i.test(T.trim());if(c(l.url))return l.url.trim();if(c(l.watch_url))return l.watch_url.trim();if(c(l.link))return l.link.trim();const _=me(l);if(!_)return"";const h=(e||"").toLowerCase();return h==="streamtape"?`https://streamtape.com/v/${_}`:h==="doodstream"||h==="dood"?`https://dood.to/e/${_}`:h==="mixdrop"?`https://mixdrop.co/f/${_}`:h==="lulustream"?`https://lulustream.com/${_}.html`:h==="voe"?`https://voe.sx/${_}`:""}var Bn=s('<svg width=16 height=16 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z">'),Rn=s('<svg width=16 height=16 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polygon points="23 7 16 1 2 1 2 23 23 23 23 7"></polygon><polyline points="16 1 16 8 23 8"></polyline><line x1=8 y1=13 x2=16 y2=13></line><line x1=8 y1=17 x2=16 y2=17>'),Hn=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10">'),En=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><circle cx=11 cy=11 r=8></circle><line x1=21 y1=21 x2=16.65 y2=16.65>'),An=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22">'),Un=s('<svg width=12 height=12 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2.5 stroke-linecap=round stroke-linejoin=round><polyline points="9 18 15 12 9 6">'),On=s('<svg width=11 height=11 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><line x1=12 y1=5 x2=12 y2=19></line><polyline points="19 12 12 19 5 12">'),Vn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><circle cx=6 cy=6 r=3></circle><circle cx=6 cy=18 r=3></circle><line x1=20 y1=4 x2=8.12 y2=15.88></line><line x1=14.47 y1=14.48 x2=20 y2=20></line><line x1=8.12 y1=8.12 x2=12 y2=12>'),qn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><rect x=9 y=9 width=13 height=13 rx=2 ry=2></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1">'),Gn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x=8 y=2 width=8 height=4 rx=1 ry=1>'),Kn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z">'),Yn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71">'),Wn=s('<svg width=14 height=14 viewBox="0 0 24 24"stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z">'),Xn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx=12 cy=12 r=3>'),Qn=s('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1=10 y1=11 x2=10 y2=17></line><line x1=14 y1=11 x2=14 y2=17>'),Jn=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1=10 y1=14 x2=21 y2=3>'),Zn=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18">'),el=s('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><line x1=4 y1=9 x2=20 y2=9></line><line x1=4 y1=15 x2=20 y2=15></line><line x1=10 y1=3 x2=8 y2=21></line><line x1=16 y1=3 x2=14 y2=21>');const tl=()=>Bn(),nl=()=>Rn(),ll=()=>Hn(),rl=()=>En(),ol=()=>An(),bn=()=>Un(),Yt=()=>On(),il=()=>Vn(),cn=()=>qn(),sl=()=>Gn(),xn=()=>Kn(),pn=()=>Yn(),al=(e={})=>(()=>{var l=Wn();return v(()=>Re(l,"fill",e.filled?"currentColor":"none")),l})(),hn=()=>Xn(),dl=()=>Qn(),$n=()=>Jn(),cl=()=>Zn(),pl=()=>el();var fl=s('<tr class=fm-row><td class="fm-td fm-td-check"><div class=fm-skel style=width:14px;height:14px;border-radius:3px></div></td><td class="fm-td fm-td-name"><div style=display:flex;align-items:center;gap:10px><div class=fm-skel style=width:16px;height:16px;border-radius:3px;flex-shrink:0></div><div class=fm-skel></div></div></td><td class=fm-td><div class=fm-skel style=width:50px;height:13px></div></td><td class=fm-td><div class=fm-skel style=width:80px;height:13px></div></td><td class=fm-td><div class=fm-skel style=width:55px;height:13px>');function ul(){const e=40+Math.random()*30|0;return(()=>{var l=fl(),c=l.firstChild,_=c.nextSibling,h=_.firstChild,T=h.firstChild,le=T.nextSibling;return v(B=>kt(le,`width:${e}%;height:13px`,B)),l})()}var gl=s('<div role=menu aria-label="Context Menu"class=pr-cm-root><div class=pr-cm-group-label>Edit'),fn=s("<div role=separator class=pr-cm-separator>"),ml=s("<span class=pr-cm-submenu-arrow>"),bl=s('<div role=menu aria-label="Copy to Host submenu"style=max-height:280px;overflow-y:auto;min-width:225px><div class=pr-cm-group-label>Target Host Account'),xl=s("<div role=menuitem tabindex=-1><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>"),hl=s('<div role=menuitem class=pr-cm-item><span class="pr-cm-item-icon inline-flex"></span><span class=pr-cm-item-label style=overflow:hidden;text-overflow:ellipsis> <span style=color:#64748b;font-size:11px>(<!>)'),$l=s("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy Share Link"),vl=s("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy Embed HTML"),_l=s("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Open in New Tab"),yl=s('<div role=menu aria-label="Share submenu"><div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy <!> ID');function wl(e){let l;const[c,_]=y(-1),[h,T]=y(null),le=pe(()=>e.menuState?.item||null),B=()=>e.menuState?.x??0,ve=()=>e.menuState?.y??0,re=pe(()=>(e.accounts||[]).filter(d=>!(d.hostname===e.hostname&&(d.title||"")===(e.accountTitle||"")))),H=pe(()=>{const d=le();if(!d)return[];const $=e.clipboardItem,k=e.isFavorite,p=re(),E=Ln(e.hostname),A=Nn(e.hostname),P=(e.hostname||"").toLowerCase().trim()==="telegram",m=[{kind:"action",id:"cut",label:"Cut",icon:()=>r(il,{}),disabled:d._type==="folder",run:()=>{e.onCut(d),e.onClose()}}];return(d._type!=="folder"||E)&&m.push({kind:"action",id:"copy",label:d._type==="folder"?"Copy Folder (Sync)":"Copy",icon:()=>r(cn,{}),disabled:!1,run:()=>{e.onCopy(d),e.onClose()}}),m.push({kind:"action",id:"paste",label:$?`Paste (${$.mode==="cut"?"Move":"Copy"} from ${$.srcHostname==="local"?"Local File":$.srcHostname||e.hostname})`:"Paste",icon:()=>r(sl,{}),disabled:!$,run:()=>{$&&(e.onPaste(d),e.onClose())}}),d._type==="folder"&&E&&e.onSyncFolderDialog&&m.push({kind:"action",id:"sync_folder_dialog",label:"Sync Folder (Options)...",icon:()=>Y.refresh("w-3.5 h-3.5"),disabled:!1,run:()=>{e.onSyncFolderDialog?.(d),e.onClose()}}),p.length>0&&e.onCopyToHost&&(d._type!=="folder"||E)&&m.push({kind:"action",id:"copy_to_host",label:d._type==="folder"?"Sync Folder to Host":"Copy to Host",icon:()=>r(cn,{}),hasSubmenu:!0,submenuType:"copy_to_host",disabled:!1,run:()=>T("copy_to_host")}),d._type!=="folder"&&A&&e.onDownloadToLocal&&m.push({kind:"action",id:"download_to_local",label:P?"Download to Local (MTProto)":"Download to Local (Multi-Seg)",icon:()=>Y.download("w-3.5 h-3.5"),disabled:!1,run:()=>{e.onDownloadToLocal?.(d),e.onClose()}}),m.push({kind:"action",id:"rename",label:"Rename",icon:()=>r(xn,{}),disabled:!1,run:()=>{e.onRename(d),e.onClose()}},{kind:"separator"},{kind:"action",id:"share",label:"Share",icon:()=>r(pn,{}),hasSubmenu:!0,submenuType:"share",disabled:!1,run:()=>T("share")},{kind:"action",id:"favorite",label:k?"Remove from favorites":"Add to favorites",icon:()=>r(al,{filled:k}),disabled:!1,run:()=>{e.onToggleFavorite(d),e.onClose()}},{kind:"action",id:"preview",label:d._type==="folder"?"Open Folder":"Preview",icon:()=>r(hn,{}),disabled:!1,run:()=>{e.onPreview(d),e.onClose()}},{kind:"separator"},{kind:"action",id:"delete",label:"Delete",icon:()=>r(dl,{}),danger:!0,disabled:!1,run:()=>{e.onDelete(d),e.onClose()}}),m}),W=pe(()=>H().map((d,$)=>d.kind==="action"&&!d.disabled?$:-1).filter(d=>d!==-1));lt(()=>{if(!le()){_(-1),T(null);return}const $=k=>{const p=W(),E=H(),A=c();if(k.key==="Escape"){k.preventDefault(),e.onClose();return}if(k.key==="ArrowDown"&&p.length>0)k.preventDefault(),_(P=>{const m=p.indexOf(P);return p[(m+1)%p.length]});else if(k.key==="ArrowUp"&&p.length>0)k.preventDefault(),_(P=>{const m=p.indexOf(P);return p[(m-1+p.length)%p.length]});else if(k.key==="ArrowRight"){const P=E[A];P&&P.kind==="action"&&P.hasSubmenu&&P.submenuType&&(k.preventDefault(),T(P.submenuType))}else if(k.key==="ArrowLeft")h()&&(k.preventDefault(),T(null));else if(k.key==="Enter"||k.key===" "){const P=E[A];A>=0&&P&&P.kind==="action"&&!P.disabled&&(k.preventDefault(),P.run())}};window.addEventListener("keydown",$),wt(()=>window.removeEventListener("keydown",$))});const V=pe(()=>{const k=typeof window<"u"?window.innerWidth:1280,p=typeof window<"u"?window.innerHeight:800,E=Math.max(8,Math.min(B(),k-228-12)),A=Math.max(8,Math.min(ve(),p-368-12)),P=E+228+230>k,m=A+280>p;return{clampedX:E,clampedY:A,flipSubmenuLeft:P,flipSubmenuUp:m}});return r(C,{get when(){return le()},children:d=>(()=>{var $=gl();$.firstChild,$.$$contextmenu=p=>p.preventDefault(),$.$$click=p=>p.stopPropagation();var k=l;return typeof k=="function"?gn(k,$):l=$,t($,r(Ie,{get each(){return H()},children:(p,E)=>{if(p.kind==="separator")return fn();const A=()=>c()===E(),P=()=>!!(p.hasSubmenu&&h()===p.submenuType);return(()=>{var m=xl(),U=m.firstChild,se=U.nextSibling;return m.$$click=b=>{b.stopPropagation(),p.disabled||p.run()},m.addEventListener("mouseenter",()=>{_(E()),p.hasSubmenu&&p.submenuType?T(p.submenuType):T(null)}),t(U,()=>p.icon()),t(se,()=>p.label),t(m,r(C,{get when(){return p.hasSubmenu},get children(){var b=ml();return t(b,r(bn,{})),b}}),null),t(m,r(C,{get when(){return Ne(()=>p.submenuType==="copy_to_host")()&&P()},get children(){var b=bl();return b.firstChild,b.$$click=R=>R.stopPropagation(),t(b,r(Ie,{get each(){return re()},children:R=>(()=>{var S=hl(),F=S.firstChild,ee=F.nextSibling,ue=ee.firstChild,te=ue.nextSibling,be=te.firstChild,N=be.nextSibling;return N.nextSibling,S.$$click=oe=>{oe.stopPropagation(),e.onCopyToHost?.(d(),R),e.onClose()},t(F,(()=>{var oe=Ne(()=>typeof R.emoji=="function");return()=>oe()?R.emoji("w-3.5 h-3.5"):Y.cloud("w-3.5 h-3.5")})()),t(ee,()=>R.title||R.label,ue),t(te,()=>R.serviceName,N),S})()}),null),v(()=>Ve(b,`pr-cm-submenu ${V().flipSubmenuLeft?"pr-cm-submenu-left":""} ${V().flipSubmenuUp?"pr-cm-submenu-up":""}`)),b}}),null),t(m,r(C,{get when(){return Ne(()=>p.submenuType==="share")()&&P()},get children(){return(()=>{const b=nt(e.hostname,d()),R=d()._type!=="folder"&&/^https?:\/\//i.test(b);return(()=>{var S=yl(),F=S.firstChild,ee=F.firstChild,ue=ee.nextSibling,te=ue.firstChild,be=te.nextSibling;return be.nextSibling,S.$$click=N=>N.stopPropagation(),t(S,r(C,{when:R,get children(){return[(()=>{var N=$l(),oe=N.firstChild;return N.$$click=()=>{e.onShareAction("link",d()),e.onClose()},t(oe,r(pn,{})),N})(),(()=>{var N=vl(),oe=N.firstChild;return N.$$click=()=>{e.onShareAction("embed",d()),e.onClose()},t(oe,r(cl,{})),N})()]}}),F),F.$$click=()=>{e.onShareAction("id",d()),e.onClose()},t(ee,r(pl,{})),t(ue,()=>d()._type==="folder"?"Folder":"File",be),t(S,r(C,{when:R,get children(){return[fn(),(()=>{var N=_l(),oe=N.firstChild;return N.$$click=()=>{e.onShareAction("open",d()),e.onClose()},t(oe,r($n,{})),N})()]}}),null),v(()=>Ve(S,`pr-cm-submenu ${V().flipSubmenuLeft?"pr-cm-submenu-left":""} ${V().flipSubmenuUp?"pr-cm-submenu-up":""}`)),S})()})()}}),null),v(b=>{var R=p.disabled?"true":"false",S=p.hasSubmenu?"true":void 0,F=p.hasSubmenu?P()?"true":"false":void 0,ee=`pr-cm-item ${p.danger?"pr-cm-item-danger":""} ${p.disabled?"pr-cm-item-disabled":""} ${A()?"pr-cm-item-focused":""}`;return R!==b.e&&Re(m,"aria-disabled",b.e=R),S!==b.t&&Re(m,"aria-haspopup",b.t=S),F!==b.a&&Re(m,"aria-expanded",b.a=F),ee!==b.o&&Ve(m,b.o=ee),b},{e:void 0,t:void 0,a:void 0,o:void 0}),m})()}}),null),v(p=>kt($,`left:${V().clampedX}px;top:${V().clampedY}px;`,p)),$})()})}rt(["click","contextmenu"]);var kl=s('<div style="background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);color:#fca5a5;padding:10px 12px;border-radius:8px;font-size:12px;display:flex;align-items:center;gap:6px"><span style=display:inline-flex;color:#f87171></span><span>'),Sl=s('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px><form style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;width:100%;max-width:440px;padding:22px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.65);display:flex;flex-direction:column;gap:16px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div style=display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700><span style=color:#818cf8></span><span>Rename </span></div><button type=button style=background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center></button></div><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>New Name</label><input type=text autofocus style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #334155;border-radius:10px;color:#f8fafc;font-size:13px;outline:none"></div><div style=display:flex;justify-content:flex-end;gap:8px;padding-top:4px><button type=button style="padding:8px 16px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer">Cancel</button><button type=submit>');function Cl(e){const[l,c]=y(Ce(e.item)),[_,h]=y(!1),[T,le]=y("");let B;on(()=>{B?.focus()}),lt(()=>{c(Ce(e.item))}),lt(()=>{const H=e.item._type==="folder"?"host/renamefolder":"host/renamefile",W=V=>{h(!1),V&&V.status==="ok"?(e.onSuccess(l().trim()),e.onClose()):le(V?.message||"Rename failed")};D.on(H,W),wt(()=>D.off(H,W))});const ve=re=>{re?.preventDefault?.();const H=l().trim(),W=Ce(e.item);if(!H){le("Name cannot be empty");return}if(H===W){e.onClose();return}h(!0),le("");const V=me(e.item);e.item._type==="folder"?D.send("host/renamefolder",{hostname:e.hostname,title:e.accountTitle,folder_id:V,name:H}):D.send("host/renamefile",{hostname:e.hostname,title:e.accountTitle,file_id:V,name:H})};return(()=>{var re=Sl(),H=re.firstChild,W=H.firstChild,V=W.firstChild,d=V.firstChild,$=d.nextSibling;$.firstChild;var k=V.nextSibling,p=W.nextSibling,E=p.firstChild,A=E.nextSibling,P=p.nextSibling,m=P.firstChild,U=m.nextSibling;re.$$click=()=>e.onClose(),H.$$click=b=>b.stopPropagation(),H.addEventListener("submit",ve),t(d,r(xn,{})),t($,()=>e.item._type==="folder"?"Folder":"File",null),k.$$click=()=>e.onClose(),t(k,()=>Y.close("w-4 h-4")),t(H,r(C,{get when(){return T()},get children(){var b=kl(),R=b.firstChild,S=R.nextSibling;return t(R,()=>Y.alertTriangle("w-4 h-4")),t(S,T),b}}),p),A.$$input=b=>c(b.currentTarget.value);var se=B;return typeof se=="function"?gn(se,A):B=A,m.$$click=()=>e.onClose(),t(U,()=>_()?"Saving...":"Rename"),v(b=>{var R=_(),S=_(),F=_(),ee=`padding:8px 18px;background:#4f46e5;border:none;border-radius:8px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${_()?.6:1};`;return R!==b.e&&(A.disabled=b.e=R),S!==b.t&&(m.disabled=b.t=S),F!==b.a&&(U.disabled=b.a=F),b.o=kt(U,ee,b.o),b},{e:void 0,t:void 0,a:void 0,o:void 0}),v(()=>A.value=l()),re})()}rt(["click","input"]);var Tl=s('<div style="border-radius:10px;overflow:hidden;border:1px solid #1e293b;background:#090d16;max-height:240px;display:flex;align-items:center;justify-content:center"><img style=width:100%;height:auto;max-height:240px;object-fit:cover>'),Fl=s('<a target=_blank rel="noopener noreferrer"style="background:#4f46e5;color:#fff;padding:5px 12px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:4px"><span>Open'),zl=s('<div style="display:flex;align-items:center;gap:8px;background:#090d16;border:1px solid #1e293b;padding:10px 12px;border-radius:10px;font-family:monospace;font-size:12px"><span style=color:#38bdf8;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap></span><button style="background:#334155;border:none;color:#f8fafc;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer">Copy'),Dl=s('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px><div style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:560px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);display:flex;flex-direction:column;gap:16px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div style=display:flex;align-items:center;gap:10px;min-width:0><span style=color:#818cf8;flex-shrink:0></span><h3 style=font-size:15px;font-weight:700;margin:0;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap></h3></div><button style=background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center></button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;font-size:12px"><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Provider</div><div style=color:#f1f5f9;font-weight:600;margin-top:2px></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Size</div><div style=color:#f1f5f9;font-family:monospace;margin-top:2px></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>File / Folder ID</div><div style=color:#a5b4fc;font-family:monospace;margin-top:2px;word-break:break-all></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Uploaded</div><div style=color:#f1f5f9;font-family:monospace;margin-top:2px></div></div></div><div style=display:flex;justify-content:flex-end><button style="padding:8px 18px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#e2e8f0;font-size:12px;font-weight:600;cursor:pointer">Close');function Ml(e){return r(C,{get when(){return e.item},children:l=>{const c=()=>Ce(l()),_=()=>me(l()),h=()=>nt(e.hostname,l()),T=()=>l().single_img||l().splash_img||l().thumb||"",le=()=>parseInt(String(l().size||l().length||0),10),B=()=>l().uploaded||(l().created_at?rn(l().created_at):"—"),ve=()=>/^https?:\/\//i.test(h());return(()=>{var re=Dl(),H=re.firstChild,W=H.firstChild,V=W.firstChild,d=V.firstChild,$=d.nextSibling,k=V.nextSibling,p=W.nextSibling,E=p.firstChild,A=E.firstChild,P=A.nextSibling,m=E.nextSibling,U=m.firstChild,se=U.nextSibling,b=m.nextSibling,R=b.firstChild,S=R.nextSibling,F=b.nextSibling,ee=F.firstChild,ue=ee.nextSibling,te=p.nextSibling,be=te.firstChild;return re.$$click=()=>e.onClose(),H.$$click=N=>N.stopPropagation(),t(d,r(hn,{})),t($,c),k.$$click=()=>e.onClose(),t(k,()=>Y.close("w-4 h-4")),t(H,r(C,{get when(){return T()},get children(){var N=Tl(),oe=N.firstChild;return v(xe=>{var X=T(),He=c();return X!==xe.e&&Re(oe,"src",xe.e=X),He!==xe.t&&Re(oe,"alt",xe.t=He),xe},{e:void 0,t:void 0}),N}}),p),t(P,()=>e.hostname),t(se,()=>ct(le())),t(S,()=>_()||"—"),t(ue,B),t(H,r(C,{get when(){return h()},get children(){var N=zl(),oe=N.firstChild,xe=oe.nextSibling;return t(oe,h),xe.$$click=()=>{navigator.clipboard.writeText(h()),e.onCopyToast&&e.onCopyToast("Copied share link to clipboard")},t(N,r(C,{get when(){return ve()},get children(){var X=Fl();return X.firstChild,t(X,r($n,{}),null),v(()=>Re(X,"href",h())),X}}),null),N}}),te),be.$$click=()=>e.onClose(),re})()}})}rt(["click"]);var Il=s('<div style="background:rgba(244,63,94,0.1);border:1px solid rgba(244,63,94,0.3);color:#fda4af;padding:12px;border-radius:10px;font-size:12px;display:flex;align-items:center;gap:8px"><span style=display:inline-flex;color:#fb7185></span> <span>'),Nl=s('<div style="display:flex;align-items:center;gap:8px;background:rgba(0,0,0,0.3);padding:8px 12px;border-radius:8px;font-family:monospace;word-break:break-all"><a target=_blank style=color:#38bdf8;text-decoration:underline;flex:1></a><button style="background:#3b82f6;border:none;color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer;font-weight:600">Copy'),Ll=s('<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);color:#6ee7b7;padding:14px;border-radius:12px;font-size:12px;display:flex;flex-direction:column;gap:8px"><div style=display:flex;align-items:center;gap:6px;font-weight:700><span style=display:inline-flex;color:#34d399></span><span>Upload Successful!'),jl=s('<select style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;margin-bottom:8px">'),Pl=s("<button>"),Bl=s('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:999;padding:16px><div style="background:#0D1424;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:540px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.5);display:flex;flex-direction:column;gap:18px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div><h3 style=font-size:16px;font-weight:700;margin:0;color:#fff;display:flex;align-items:center;gap:8px><span class="inline-flex items-center gap-1.5"> <span>Upload Video to </span></span></h3><p style="font-size:11px;color:#94a3b8;margin:2px 0 0 0">Stream local video file directly from server disk</p></div><button style=background:none;border:none;color:#94a3b8;cursor:pointer;padding:4px;display:inline-flex;align-items:center></button></div><div style=display:flex;flex-direction:column;gap:14px><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>Select Local Video File (<!> found)</label><input type=text placeholder="Or enter file path e.g. downloads/sample-video.mp4"style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none"></div><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>Remote Folder ID (Optional)</label><input type=text placeholder="Root directory (or enter folder ID)"style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none"></div></div><div style="display:flex;gap:10px;justify-content:flex-end;padding-top:8px;border-top:1px solid #1e293b"><button style="padding:10px 18px;background:#1e293b;border:none;border-radius:10px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer">'),Rl=s("<option> (<!>)"),Hl=s('<div style="background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px"><div style=display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600><span style=color:#818cf8;display:flex;align-items:center;gap:6px><span class="inline-flex text-amber-400"></span><span>Streaming to <!>...</span></span><span style=color:#10b981;font-family:monospace;font-weight:700>%</span></div><div style=height:8px;background:#1e293b;border-radius:999px;overflow:hidden><div></div></div><div style=display:flex;justify-content:space-between;font-size:11px;font-family:monospace;color:#94a3b8><span>Speed: <strong style=color:#38bdf8></strong></span><span>Uploaded: <strong style=color:#f1f5f9> / ');function El(e){const[l,c]=y([]),[_,h]=y(""),[T,le]=y(e.currentFolderID||""),[B,ve]=y(!1),[re,H]=y(null),[W,V]=y(null),[d,$]=y(null),[k,p]=y(null);lt(()=>{e.hostname;const m=S=>{S.status==="ok"&&S.files&&(c(S.files),S.files.length>0&&!_()&&h(S.files[0].path))};D.on("host/local-files",m),D.send("host/local-files",{});const U=S=>{const F=k();return!!(F&&S?.upload_id&&String(S.upload_id)===F)},se=S=>{U(S)&&H({percent:Number(S.percent||0),uploaded:Number(S.uploaded||0),total:Number(S.total||0),speed:Number(S.speed||0)})},b=S=>{if(U(S)){ve(!1),p(null);const F=S.result;V(typeof F=="object"&&F!==null?F:{url:typeof F=="string"?F:""}),e.onComplete&&e.onComplete()}},R=S=>{U(S)&&(ve(!1),p(null),$(S.message||"Upload failed"))};D.on("host/upload-progress",se),D.on("host/upload-complete",b),D.on("host/upload-error",R),wt(()=>{D.off("host/local-files",m),D.off("host/upload-progress",se),D.off("host/upload-complete",b),D.off("host/upload-error",R)})});const E=()=>{if(!_().trim()){$("Please select or enter a valid local file path");return}const m=`vfm_up_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;p(m),ve(!0),$(null),V(null),H({percent:0,uploaded:0,total:0,speed:0}),D.send("host/upload",{upload_id:m,hostname:e.hostname,title:e.accountTitle||"",file_path:_().trim(),folder_id:T().trim()})},A=pe(()=>{const m=W();if(!m)return"";const U=m.url||m.watch_url||m.link||m.result?.url||m.result?.watch_url||m.result?.link;if(typeof U=="string"&&/^https?:\/\//i.test(U.trim()))return U.trim();const se=m.filecode||m.file_code||m.result?.filecode||m.result?.file_id,b=(e.hostname||"").toLowerCase();if(se){if(b==="streamtape")return`https://streamtape.com/v/${se}`;if(b==="doodstream"||b==="dood")return`https://doodstream.com/d/${se}`}return""}),P=pe(()=>yn(e.hostname||"doodstream"));return(()=>{var m=Bl(),U=m.firstChild,se=U.firstChild,b=se.firstChild,R=b.firstChild,S=R.firstChild,F=S.firstChild,ee=F.nextSibling;ee.firstChild;var ue=b.nextSibling,te=se.nextSibling,be=te.firstChild,N=be.firstChild,oe=N.firstChild,xe=oe.nextSibling;xe.nextSibling;var X=N.nextSibling,He=be.nextSibling,Le=He.firstChild,qe=Le.nextSibling,ot=te.nextSibling,Ge=ot.firstChild;return t(S,()=>Y.cloudUpload("w-4 h-4 text-indigo-400"),F),t(ee,P,null),t(ee,(()=>{var M=Ne(()=>!!e.accountTitle);return()=>M()?` · ${e.accountTitle}`:""})(),null),ue.$$click=()=>e.onClose(),t(ue,()=>Y.close("w-4 h-4")),t(U,r(C,{get when(){return d()},get children(){var M=Il(),G=M.firstChild,ae=G.nextSibling,L=ae.nextSibling;return t(G,()=>Y.alertTriangle("w-4 h-4")),t(L,d),M}}),te),t(U,r(C,{get when(){return W()},get children(){var M=Ll(),G=M.firstChild,ae=G.firstChild;return t(ae,()=>Y.checkCircle("w-4 h-4")),t(M,r(C,{get when(){return A()},get children(){var L=Nl(),j=L.firstChild,ge=j.nextSibling;return t(j,A),ge.$$click=()=>{navigator.clipboard.writeText(A()),yt({title:"Link Copied",message:"Video link copied to clipboard!",variant:"success"})},v(()=>Re(j,"href",A())),L}}),null),M}}),te),t(N,()=>l().length,xe),t(be,r(C,{get when(){return l().length>0},get children(){var M=jl();return M.addEventListener("change",G=>h(G.currentTarget.value)),t(M,r(Ie,{get each(){return l()},children:G=>(()=>{var ae=Rl(),L=ae.firstChild,j=L.nextSibling;return j.nextSibling,t(ae,()=>G.name,L),t(ae,()=>ct(G.size),j),v(()=>ae.selected=_()===G.path),v(()=>ae.value=G.path),ae})()})),v(()=>M.disabled=B()),v(()=>M.value=_()),M}}),X),X.$$input=M=>h(M.currentTarget.value),qe.$$input=M=>le(M.currentTarget.value),t(te,r(C,{get when(){return Ne(()=>!!B())()&&re()},children:M=>(()=>{var G=Hl(),ae=G.firstChild,L=ae.firstChild,j=L.firstChild,ge=j.nextSibling,Qe=ge.firstChild,Je=Qe.nextSibling;Je.nextSibling;var pt=L.nextSibling,ft=pt.firstChild,ut=ae.nextSibling,it=ut.firstChild,je=ut.nextSibling,Ze=je.firstChild,et=Ze.firstChild,Ye=et.nextSibling,Q=Ze.nextSibling,Ee=Q.firstChild,Ae=Ee.nextSibling,gt=Ae.firstChild;return t(j,()=>Y.zap("w-3.5 h-3.5")),t(ge,()=>e.hostname,Je),t(pt,()=>(M().percent||0).toFixed(1),ft),t(Ye,()=>ln(M().speed)||"0 B/s"),t(Ae,()=>ct(M().uploaded),gt),t(Ae,()=>ct(M().total),null),v(Fe=>kt(it,`height:100%;width:${M().percent||0}%;background:linear-gradient(90deg, #6366f1, #a855f7, #10b981);border-radius:999px;transition:width 0.2s;`,Fe)),G})()}),null),Ge.$$click=()=>e.onClose(),t(Ge,()=>W()?"Close":"Cancel"),t(ot,r(C,{get when(){return!W()},get children(){var M=Pl();return M.$$click=E,t(M,()=>B()?"Uploading...":"Start Video Upload"),v(G=>{var ae=B(),L=`padding:10px 22px;background:#4f46e5;border:none;border-radius:10px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${B()?.6:1};`;return ae!==G.e&&(M.disabled=G.e=ae),G.t=kt(M,L,G.t),G},{e:void 0,t:void 0}),M}}),null),v(M=>{var G=B(),ae=B(),L=B();return G!==M.e&&(X.disabled=M.e=G),ae!==M.t&&(qe.disabled=M.t=ae),L!==M.a&&(Ge.disabled=M.a=L),M},{e:void 0,t:void 0,a:void 0}),v(()=>X.value=_()),v(()=>qe.value=T()),m})()}rt(["click","input"]);var Al=s('<div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2"><span>'),Ul=s('<div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Delete Extra Destination Files</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"><option value=after>Delete After (Safest — aborted on IO error)</option><option value=during>Delete During</option><option value=before>Delete Before (Free quota first)</option><option value=never>Never Delete'),Ol=s('<div class="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"><div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5 text-xs animate-scaleUp"><div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-800"><div class="flex items-center gap-3"><div class="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0"></div><div><h2 class="text-sm sm:text-base font-bold text-white flex items-center gap-2"><span>One-Time Cloud Folder Sync</span><span class="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-mono text-indigo-300">1-Time · Smart Sync</span></h2><p class="text-[11px] text-slate-400 mt-0.5">Source: <strong class=text-slate-200> (<!>)</strong> / <span class="font-mono text-indigo-300"></span></p></div></div><button type=button class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"></button></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5"><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Destination Account</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"></select></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Destination Parent Folder ID (Optional)</label><input type=text placeholder="Root folder (creates subfolder automatically)"class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono text-xs outline-none focus:border-indigo-500"></div></div><div class="grid grid-cols-3 gap-2"></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5"><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Compare Policy</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"><option value=size_mtime>Size &amp; ModTime (Default)</option><option value=size_only>Size Only (--size-only)</option><option value=ignore_existing>Skip Existing (--ignore-existing)</option><option value=update_newer>Skip Newer on Dest (--update)</option></select></div></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Transfers (1–16)</label><input type=number min=1 max=16 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Checkers (1–16)</label><input type=number min=1 max=16 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Max Retries</label><input type=number min=0 max=8 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Max Delete (0=∞)</label><input type=number min=0 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Include Globs (comma separated)</label><input type=text placeholder="e.g. *.mp4, *.mkv (empty = all)"class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Exclude Globs (comma separated)</label><input type=text placeholder="*.tmp, *.part, .DS_Store"class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div></div><label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none"><input type=checkbox class=accent-indigo-500><span>Mirror empty subdirectories (--create-empty-src-dirs)</span></label><div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800"><div class="flex flex-wrap items-center gap-2"><button type=button class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"></button><button type=button class="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"title="Save as a recurring folder watcher in /tasks to auto-sync newly added files"></button></div><div class="flex items-center gap-2"><button type=button class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer">Cancel</button><button type=button class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md transition-all cursor-pointer disabled:opacity-50">'),Vl=s("<option> (<!>)"),ql=s('<button type=button><div class="font-bold text-xs"></div><div class="text-[10px] text-slate-400 mt-0.5 leading-snug">'),Gl=s('<div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1"><div class="font-bold text-[11px] flex items-center gap-1.5"><span> error(s) occurred while scanning folders:</span></div><ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">'),Kl=s('<div class="max-h-44 overflow-y-auto divide-y divide-slate-800/60 border border-slate-800 rounded-lg">'),Yl=s('<div class="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5 space-y-2.5"><div class="flex flex-wrap items-center justify-between gap-2"><span class="font-bold text-indigo-300">Dry-Run Sync Plan Preview</span><div class="flex flex-wrap items-center gap-2 text-[11px] font-mono"><span class=text-emerald-400>Copy: </span><span class=text-sky-400>Update: </span><span class=text-slate-400>Skip: </span><span class=text-rose-400>Delete: </span><span class=text-indigo-300>Transfer: '),Wl=s("<li>"),Xl=s('<div class="text-[11px] text-emerald-400">Destination is already in sync with source — 0 changes needed!'),Ql=s('<div class="text-[11px] text-rose-300 font-semibold">Dry-run could not complete cleanly due to errors above.'),Jl=s('<div class="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"><div class="flex items-center gap-2 min-w-0"><span></span><span class="font-mono text-slate-200 truncate"></span></div><span class="text-[10px] text-slate-500 shrink-0">');const Zl={copy:"bg-emerald-500/15 text-emerald-300 border-emerald-500/30",update:"bg-sky-500/15 text-sky-300 border-sky-500/30",skip:"bg-slate-700/40 text-slate-400 border-slate-700",delete:"bg-rose-500/15 text-rose-300 border-rose-500/30",mkdir:"bg-indigo-500/15 text-indigo-300 border-indigo-500/30",rmdir:"bg-rose-500/15 text-rose-300 border-rose-500/30"};function er(e){const l=pe(()=>e.accounts.filter(L=>!(L.hostname===e.srcHostname&&(L.title||"")===(e.srcAccountTitle||"")))),c=()=>e.initialTargetAccount?e.initialTargetAccount.key:l()[0]?.key||e.accounts[0]?.key||"",[_,h]=y(c()),[T,le]=y(""),[B,ve]=y("copy"),[re,H]=y("size_mtime"),[W,V]=y("after"),[d,$]=y(4),[k,p]=y(4),[E,A]=y(0),[P,m]=y(3),[U,se]=y(""),[b,R]=y("*.tmp, *.part, .DS_Store"),[S,F]=y(!1),[ee,ue]=y(!1),[te,be]=y(!1),[N,oe]=y(!1),[xe,X]=y(null),[He,Le]=y(null),qe=pe(()=>e.accounts.find(L=>L.key===_())||l()[0]||e.accounts[0]||null),ot=L=>L.split(",").map(j=>j.trim()).filter(Boolean),Ge=L=>{const j=qe();return{mode:B(),compare_mode:re(),delete_mode:B()==="sync"?W():"never",max_delete:Math.max(0,E()),transfers:Math.max(1,Math.min(16,d())),checkers:Math.max(1,Math.min(16,k())),max_retries:Math.max(0,Math.min(8,P())),dry_run:L,include_globs:ot(U()),exclude_globs:ot(b()),create_empty_dirs:S(),src_hostname:e.srcHostname,src_title:e.srcAccountTitle,src_folder_id:me(e.srcFolder),src_folder_name:Ce(e.srcFolder),dst_hostname:j?.hostname||"",dst_title:j?.title||"",dst_folder_id:T().trim()}},M=async()=>{if(!qe()){X("Select a destination cloud account first.");return}ue(!0),X(null),Le(null);try{const j=await D.request("host/copyfolder",Ge(!0),95e3);j?.status==="ok"&&j.summary?Le(j.summary):X(j?.message||"Dry-run preview failed")}catch(j){X(j?.message||"Dry-run preview failed")}finally{ue(!1)}},G=async()=>{const L=qe();if(!L){X("Select a destination cloud account first.");return}be(!0),X(null);try{const j=await D.request("host/copyfolder",Ge(!1));j?.status==="ok"?(e.onStarted(j.task_id||"",`${B().toUpperCase()} "${Ce(e.srcFolder)}" (${e.srcHostname} → ${L.serviceName||L.hostname})`),e.onClose()):X(j?.message||"Failed to start folder sync")}catch(j){X(j?.message||"Failed to start folder sync")}finally{be(!1)}},ae=async()=>{const L=qe();if(!L){X("Select a destination cloud account first.");return}oe(!0),X(null);try{const j=Ce(e.srcFolder),ge=await D.request("tasks/create",{...Ge(!1),name:`Watch ${j} (${e.srcHostname} → ${L.hostname})`,enabled:!0,run_mode:"watch",interval_minutes:15,run_immediately:!1});if(ge?.status==="ok"){const Qe=`Saved "${j}" to Task Runner (/tasks)`;e.onSaved&&e.onSaved(Qe),e.onClose()}else X(ge?.message||"Failed to save to Task Runner")}catch(j){X(j?.message||"Failed to save to Task Runner")}finally{oe(!1)}};return(()=>{var L=Ol(),j=L.firstChild,ge=j.firstChild,Qe=ge.firstChild,Je=Qe.firstChild,pt=Je.nextSibling,ft=pt.firstChild,ut=ft.nextSibling,it=ut.firstChild,je=it.nextSibling,Ze=je.firstChild,et=Ze.nextSibling;et.nextSibling;var Ye=je.nextSibling,Q=Ye.nextSibling,Ee=Qe.nextSibling,Ae=ge.nextSibling,gt=Ae.firstChild,Fe=gt.firstChild,mt=Fe.nextSibling,It=gt.nextSibling,Xt=It.firstChild,Nt=Xt.nextSibling,Lt=Ae.nextSibling,st=Lt.nextSibling,St=st.firstChild,bt=St.firstChild,tt=bt.nextSibling,Ue=st.nextSibling,Ke=Ue.firstChild,Ct=Ke.firstChild,Tt=Ct.nextSibling,xt=Ke.nextSibling,ht=xt.firstChild,jt=ht.nextSibling,Ft=xt.nextSibling,Pt=Ft.firstChild,Bt=Pt.nextSibling,Qt=Ft.nextSibling,Rt=Qt.firstChild,zt=Rt.nextSibling,Ht=Ue.nextSibling,Et=Ht.firstChild,At=Et.firstChild,Ut=At.nextSibling,Jt=Et.nextSibling,Zt=Jt.firstChild,Ot=Zt.nextSibling,Vt=Ht.nextSibling,qt=Vt.firstChild,Gt=Vt.nextSibling,n=Gt.firstChild,i=n.firstChild,g=i.nextSibling,f=n.nextSibling,x=f.firstChild,I=x.nextSibling;return L.$$click=a=>{a.target===a.currentTarget&&e.onClose()},t(Je,()=>Y.refresh("w-5 h-5")),t(je,()=>e.srcHostname,Ze),t(je,()=>e.srcAccountTitle||"default",et),t(Q,()=>Ce(e.srcFolder)),Ee.$$click=()=>e.onClose(),t(Ee,()=>Y.close("w-4 h-4")),t(j,r(C,{get when(){return xe()},get children(){var a=Al(),o=a.firstChild;return t(a,()=>Y.alertTriangle("w-4 h-4 shrink-0"),o),t(o,xe),a}}),Ae),mt.addEventListener("change",a=>{h(a.currentTarget.value),Le(null)}),t(mt,r(Ie,{get each(){return e.accounts},children:a=>(()=>{var o=Vl(),J=o.firstChild,O=J.nextSibling;return O.nextSibling,t(o,()=>a.title||a.label,J),t(o,()=>a.serviceName,O),v(()=>o.selected=a.key===_()),v(()=>o.value=a.key),o})()})),Nt.$$input=a=>{le(a.currentTarget.value),Le(null)},t(Lt,()=>[{id:"copy",label:"Copy",desc:"Copy new/changed only (no delete)"},{id:"sync",label:"Sync (Mirror)",desc:"Mirror exact tree (safe delete-after)"},{id:"move",label:"Move",desc:"Copy then delete verified source"}].map(a=>(()=>{var o=ql(),J=o.firstChild,O=J.nextSibling;return o.$$click=()=>{ve(a.id),Le(null)},t(J,()=>a.label),t(O,()=>a.desc),v(()=>Ve(o,`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${B()===a.id?"bg-indigo-600/20 border-indigo-500 text-white shadow-sm":"bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"}`)),o})())),tt.addEventListener("change",a=>{H(a.currentTarget.value),Le(null)}),t(st,r(C,{get when(){return B()==="sync"},get children(){var a=Ul(),o=a.firstChild,J=o.nextSibling;return J.addEventListener("change",O=>{V(O.currentTarget.value),Le(null)}),v(()=>J.value=W()),a}}),null),Tt.$$input=a=>$(Number(a.currentTarget.value)||4),jt.$$input=a=>p(Number(a.currentTarget.value)||4),Bt.$$input=a=>{const o=parseInt(a.currentTarget.value,10);m(Number.isNaN(o)?3:Math.max(0,Math.min(8,o)))},zt.$$input=a=>A(Math.max(0,Number(a.currentTarget.value)||0)),Ut.$$input=a=>se(a.currentTarget.value),Ot.$$input=a=>R(a.currentTarget.value),qt.addEventListener("change",a=>F(a.currentTarget.checked)),t(j,r(C,{get when(){return He()},children:a=>(()=>{var o=Yl(),J=o.firstChild,O=J.firstChild,$e=O.nextSibling,ye=$e.firstChild;ye.firstChild;var ze=ye.nextSibling;ze.firstChild;var De=ze.nextSibling;De.firstChild;var de=De.nextSibling;de.firstChild;var Me=de.nextSibling;return Me.firstChild,t(ye,()=>a().to_copy_count,null),t(ze,()=>a().to_update_count,null),t(De,()=>a().skipped_files,null),t(de,()=>a().to_delete_count,null),t(Me,()=>ct(a().total_bytes),null),t(o,r(C,{get when(){return(a().errors||[]).length>0},get children(){var we=Gl(),q=we.firstChild,fe=q.firstChild,at=fe.firstChild,We=q.nextSibling;return t(q,()=>Y.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400"),fe),t(fe,()=>(a().errors||[]).length,at),t(We,r(Ie,{get each(){return a().errors||[]},children:$t=>(()=>{var dt=Wl();return t(dt,$t),dt})()})),we}}),null),t(o,r(C,{get when(){return(a().planned_actions||[]).length>0},get fallback(){return r(C,{get when(){return(a().errors||[]).length===0},get fallback(){return Ql()},get children(){return Xl()}})},get children(){var we=Kl();return t(we,r(Ie,{get each(){return a().planned_actions||[]},children:q=>(()=>{var fe=Jl(),at=fe.firstChild,We=at.firstChild,$t=We.nextSibling,dt=at.nextSibling;return t(We,()=>q.action),t($t,()=>q.rel_path),t(dt,(()=>{var Oe=Ne(()=>!!q.size);return()=>Oe()?ct(q.size):q.reason||""})()),v(Oe=>{var Dt=`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase shrink-0 ${Zl[q.action]||"bg-slate-800 text-slate-300 border-slate-700"}`,vt=q.rel_path;return Dt!==Oe.e&&Ve(We,Oe.e=Dt),vt!==Oe.t&&Re($t,"title",Oe.t=vt),Oe},{e:void 0,t:void 0}),fe})()})),we}}),null),o})()}),Gt),i.$$click=()=>void M(),t(i,()=>ee()?"Scanning Trees...":"Dry-Run Preview"),g.$$click=()=>void ae(),t(g,()=>N()?"Saving...":"+ Save to Task Runner"),x.$$click=()=>e.onClose(),I.$$click=()=>void G(),t(I,(()=>{var a=Ne(()=>!!te());return()=>a()?"Starting...":`Run 1-Time ${B().toUpperCase()} (${d()}x)`})()),v(a=>{var o=ee()||te()||N(),J=ee()||te()||N(),O=te()||ee()||N();return o!==a.e&&(i.disabled=a.e=o),J!==a.t&&(g.disabled=a.t=J),O!==a.a&&(I.disabled=a.a=O),a},{e:void 0,t:void 0,a:void 0}),v(()=>mt.value=_()),v(()=>Nt.value=T()),v(()=>tt.value=re()),v(()=>Tt.value=d()),v(()=>jt.value=k()),v(()=>Bt.value=P()),v(()=>zt.value=E()),v(()=>Ut.value=U()),v(()=>Ot.value=b()),v(()=>qt.checked=S()),L})()}rt(["click","input"]);var tr=s('<button class="fm-tool-btn fm-tool-btn-back">← Back to Accounts'),nr=s("<div class=fm-account-pill><span class=fm-account-dot></span><span class=fm-account-pill-label>Account:</span><strong class=fm-account-pill-title>"),lr=s('<div style="margin:8px 16px 0;padding:8px 14px;background:rgba(15,23,42,0.85);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px"><span style=color:#c7d2fe;font-weight:700> selected</span><div style=display:flex;align-items:center;gap:8px><button type=button class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"><span></span></button><button type=button class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50">Clear'),rr=s('<div class=fm-error-bar><span class="inline-flex mr-1.5 text-rose-400"></span><span></span><button class=fm-error-retry>Retry'),or=s("<strong>–"),ir=s("<strong>"),sr=s("<span class=fm-page-breakdown>(<!> <!>, <!> <!>)"),ar=s('<button type=button class="fm-page-btn fm-page-btn-active"title="Fetch next page from remote provider">'),dr=s('<div class=fm-pagination><div class=fm-page-summary></div><div class=fm-page-controls><button type=button class=fm-page-btn title="First page">«</button><button type=button class=fm-page-btn title="Previous page">‹ Prev</button><button type=button class=fm-page-btn title="Next page">Next ›</button><button type=button class=fm-page-btn title="Last page">»</button></div><div class=fm-page-size-wrap><span class=fm-page-info>Per page:</span><select class=fm-page-size-select>'),cr=s("<div class=pr-cm-toast>"),pr=s('<div class=fm-root><div class=fm-toolbar><div class=fm-toolbar-left><button class="fm-tool-btn fm-tool-btn-primary inline-flex items-center gap-1.5"><span>Upload</span></button><button class="fm-tool-btn inline-flex items-center gap-1.5"><span>Create Folder</span></button><button class=fm-tool-btn> Reload</button></div></div><div class=fm-nav-bar><div class=fm-breadcrumbs></div><div class=fm-search-wrap><input class=fm-search type=text placeholder="Input search text"></div></div><div class=fm-table-wrap><table class=fm-table><thead><tr><th class="fm-th fm-th-check"><input type=checkbox class=fm-checkbox title="Select all items on this page"></th><th class="fm-th fm-th-name"><button type=button class=fm-sort-btn>Name </button></th><th class="fm-th fm-th-filter"aria-label=Actions></th><th class=fm-th><button type=button class=fm-sort-btn>Views </button></th><th class=fm-th><button type=button class=fm-sort-btn>Created At </button></th><th class=fm-th><button type=button class=fm-sort-btn>Size </button></th></tr></thead><tbody>'),fr=s('<button class="fm-tool-btn inline-flex items-center gap-1.5"style=background:rgba(79,70,229,0.2);border-color:rgba(99,102,241,0.5);color:#c7d2fe><span>Paste "<!>" (<!>)'),ur=s('<button class="fm-tool-btn inline-flex items-center"title="Clear clipboard"style="padding:5px 8px;color:#94a3b8">'),gr=s('<div style="margin:8px 16px 0;padding:10px 14px;background:rgba(79,70,229,0.14);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;flex-direction:column;gap:6px"><div style=display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:#e0e7ff><span class="inline-flex items-center gap-1.5"> <span></span></span><div class="flex items-center gap-2 shrink-0"><span>%</span></div></div><div style=height:5px;background:#1e293b;border-radius:999px;overflow:hidden><div>'),mr=s('<button type=button class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer">Cancel'),br=s("<span class=fm-crumb-sep>"),xr=s("<span class=fm-crumb-wrap><button>"),hr=s('<tr><td colspan=6 class=fm-empty-cell><div class=fm-empty><div class="fm-empty-icon flex justify-center text-slate-600 mb-2"></div><p class=fm-empty-title></p><p class=fm-empty-sub>'),un=s('<span class="pr-cm-fav-badge inline-flex items-center"title=Favorited>'),$r=s('<tr><td class="fm-td fm-td-check"><input type=checkbox class=fm-checkbox></td><td class="fm-td fm-td-name"><button class=fm-folder-btn><span class=fm-folder-icon></span><span></span></button></td><td class="fm-td fm-td-action"style=position:relative><button class=fm-action-dots title="Right-click or click for actions">···</button></td><td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—'),vr=s('<tr><td class="fm-td fm-td-check"><input type=checkbox class=fm-checkbox></td><td class="fm-td fm-td-name"><span class=fm-file-icon></span><span class=fm-file-name style=cursor:pointer></span></td><td class="fm-td fm-td-action"style=position:relative><button class=fm-action-dots title="Right-click or click for actions">···</button></td><td class="fm-td fm-meta"></td><td class="fm-td fm-meta"></td><td class="fm-td fm-meta">'),_r=s("<span>0 matching items on loaded pages"),yr=s("<button type=button>"),wr=s("<span class=fm-page-ellipsis>"),kr=s("<option>");function Sr(){try{const e=parseInt(localStorage.getItem("up_cloud_page_size")||"25",10);if([10,25,50,100,200].includes(e))return e}catch{}return 25}function Cr(e,l){if(l<=7)return Array.from({length:l},(T,le)=>le+1);const c=[1],_=Math.max(2,e-1),h=Math.min(l-1,e+1);_>2&&c.push("…");for(let T=_;T<=h;T++)c.push(T);return h<l-1&&c.push("…"),c.push(l),c}function Tr(e){const l=()=>e.hostname||"doodstream",c=()=>e.accountTitle||"",_=()=>e.accounts||[],h=()=>e.clipboardItem??null,T=n=>{e.setClipboardItem&&e.setClipboardItem(n)},[le,B]=y([{id:"",name:"Home"}]),[ve,re]=y([]),[H,W]=y([]),[V,d]=y(1),[$,k]=y(Sr()),[p,E]=y("name"),[A,P]=y("asc"),[m,U]=y(!1),[se,b]=y(!1),[R,S]=y(""),[F,ee]=y(!1),[ue,te]=y(null),[be,N]=y(""),[oe,xe]=y(new Set),[X,He]=y(null),[Le,qe]=y(jn()),[ot,Ge]=y(null),[M,G]=y(null),[ae,L]=y(null),[j,ge]=y(null),[Qe,Je]=y(!1),[pt,ft]=y(null),[ut,it]=y(null),[je,Ze]=y(!1);let et=0,Ye=null;const Q=n=>{L(n),Ye&&clearTimeout(Ye),Ye=setTimeout(()=>L(null),2600)};wt(()=>{Ye&&clearTimeout(Ye)});const Ee=pe(()=>{const n=le(),i=n[n.length-1];return i?.id!==void 0&&i?.id!==null?String(i.id):""}),Ae=(n,i=!1,g="")=>{const f=++et,x=(g||"").trim(),I=!!x;I?b(!0):(U(!0),b(!1),S(""),ee(!1),xe(new Set)),te(null);const a=n!=null?String(n):"",o=l(),J=c();D.request(`host/${o}-files`,{title:J,fld_id:a,folder_id:a,page_token:x,no_cache:i},3e4).then(O=>{if(f!==et)return;if(U(!1),b(!1),!O||O.status==="error"){te(O?.message||"Failed to load folder");return}let $e=[],ye=[];if(Array.isArray(O.list))for(const de of O.list)de?.type==="folder"?$e.push(de):ye.push(de);else{const de=O.data?.result||O.data||{};$e=Array.isArray(de.folders)?de.folders:[],ye=Array.isArray(de.files)?de.files:[]}const ze=O.pagination||O.data?.pagination||{},De=typeof ze.next_token=="string"?ze.next_token.trim():"";S(De),ee(!!(ze.has_more&&De)),I?(re(de=>{const Me=new Set(de.map(q=>me(q)||q.name||"")),we=[...de];for(const q of $e){const fe=me(q)||q.name||"";(!fe||!Me.has(fe))&&(fe&&Me.add(fe),we.push(q))}return we}),W(de=>{const Me=new Set(de.map(q=>me(q)||q.name||q.title||"")),we=[...de];for(const q of ye){const fe=me(q)||q.name||q.title||"";(!fe||!Me.has(fe))&&(fe&&Me.add(fe),we.push(q))}return we})):(re($e),W(ye))}).catch(O=>{f===et&&(U(!1),b(!1),te(O?.message||"Failed to load folder"))})},gt=()=>{const n=R();!n||se()||m()||Ae(Ee(),!1,n)},Fe=()=>Ae(Ee(),!0);let mt=`${l()}:${c()}`;lt(()=>{const n=`${l()}:${c()}`;n!==mt&&(mt=n,B([{id:"",name:"Home"}]),N(""),d(1))}),on(()=>{const n=()=>He(null);window.addEventListener("click",n),window.addEventListener("scroll",n,!0),wt(()=>{window.removeEventListener("click",n),window.removeEventListener("scroll",n,!0)})}),lt(()=>{const n=l();c();const i=o=>{o.status==="error"?(yt({title:"Create Folder Failed",message:o.message,variant:"error"}),U(!1)):Fe()};D.on(`host/${n}-createfolder`,i);const g=o=>{je()||(o.status==="error"?(yt({title:"Delete Failed",message:o.message,variant:"error"}),U(!1)):Fe())};D.on(`host/${n}-deletefile`,g),D.on(`host/${n}-deletefolder`,g);const f=o=>{const J=Number(o?.percent||0).toFixed(1),O=o?.speed!==void 0&&o?.speed!==null?Number(o.speed):o?.speed_mbps?Number(o.speed_mbps)*1024*1024:0,$e=ln(O),ye=$e?` (${$e})`:"";ge({text:`${o?.mode==="cut"?"Moving":"Copying"} "${o?.file_name||"file"}" (${o?.src_hostname} → ${o?.dst_hostname}) — ${J}%${ye}`,pct:Number(o?.percent||0)})},x=o=>{if(ge(null),o?.status==="error")te(o.message||"Cross-host copy failed"),Q(`Copy failed: ${o.message||"Unknown error"}`);else if(o?.status==="cancelled")Q(o?.message||"Transfer canceled");else{if((o?.mode==="cut"||o?.mode==="move")&&!o?.warning){const J=h();J&&J.mode==="cut"&&T(null)}Q(o?.message||"File copied successfully"),Fe()}},I=o=>{o?.task_id&&it(String(o.task_id));const J=Number(o?.percent||0).toFixed(1),O=Number(o?.completed_files||0)+Number(o?.updated_files||0),$e=Number(o?.skipped_files||0),ye=Number(o?.deleted_files||0),ze=Number(o?.total_files||0),De=o?.phase?`[${String(o.phase).toUpperCase()}] `:"",de=Array.isArray(o?.active_transfers)?o.active_transfers.length:0,Me=de>1?` — ${de} active transfers`:o?.current_file?` — ${o.current_file}`:"",we=$e>0?`, ${$e} skipped`:"",q=ye>0?`, ${ye} deleted`:"",fe=o?.speed_bps>0?` (${ln(o.speed_bps)})`:"";ge({text:`${De}"${o?.folder_name||"folder"}" (${O}/${ze}${we}${q}) ${J}%${fe}${Me}`,pct:Number(o?.percent||0)})},a=o=>{o?.started||o?.dry_run||(ge(null),it(null),o?.status==="error"?(te(o.message||"Folder sync failed"),Q(`Folder sync failed: ${o.message||"Unknown error"}`)):(Q(o?.message||"Folder synced successfully"),Fe()))};D.on("host/copy-progress",f),D.on("host/copyfile",x),D.on("host/copyfolder-progress",I),D.on("host/copyfolder",a),wt(()=>{D.off(`host/${n}-createfolder`,i),D.off(`host/${n}-deletefile`,g),D.off(`host/${n}-deletefolder`,g),D.off("host/copy-progress",f),D.off("host/copyfile",x),D.off("host/copyfolder-progress",I),D.off("host/copyfolder",a)})}),lt(()=>{const n=Ee();l(),c(),Ae(n)});const It=n=>{const i=n.fld_id!==void 0&&n.fld_id!==null&&n.fld_id!==""?n.fld_id:n.id!==void 0&&n.id!==null?n.id:"",g=String(i);B(f=>[...f,{id:g,name:n.name||"Folder"}]),N(""),d(1)},Xt=n=>{B(i=>i.slice(0,n+1)),N(""),d(1)},Nt=async()=>{const n=await wn({title:"Create New Folder",message:"Enter a name for the new remote folder:",placeholder:"New folder name...",confirmText:"Create Folder"});n&&(U(!0),D.send(`host/${l()}-createfolder`,{title:c(),parent_id:Ee(),name:n}))},Lt=async n=>{const i=n.name||n.title||n.file_code;if(await nn({title:n._type==="folder"?"Delete Remote Folder":"Delete Remote File",message:`Are you sure you want to permanently delete "${i}"?`,confirmText:"Delete",variant:"danger"}))if(U(!0),n._type==="folder"){const f=n.fld_id!==void 0&&n.fld_id!==null?String(n.fld_id):String(n.id||n.code||"");D.send(`host/${l()}-deletefolder`,{title:c(),folder_id:f,fld_id:f})}else{const f=n.file_code||n.filecode||n.code||n.id;D.send(`host/${l()}-deletefile`,{title:c(),file_id:String(f)})}},st=pe(()=>{const n=be().trim().toLowerCase(),i=A()==="asc"?1:-1,g=ve().filter(f=>!n||(f.name||"").toLowerCase().includes(n)).map((f,x)=>({...f,_type:"folder",_key:"f_"+(f.fld_id??f.id??f.code??x)}));return g.sort((f,x)=>(f.name||"").localeCompare(x.name||"")*i),g}),St=pe(()=>{const n=be().trim().toLowerCase(),i=p(),g=A()==="asc"?1:-1,f=H().filter(x=>!n||(x.title||x.name||x.file_code||x.filecode||"").toLowerCase().includes(n)).map((x,I)=>({...x,_type:"file",_key:"fi_"+(x.file_code||x.filecode||x.code||x.id||I)}));return f.sort((x,I)=>{if(i==="views")return(parseInt(String(x.views||0),10)-parseInt(String(I.views||0),10))*g;if(i==="size")return(parseInt(String(x.size||0),10)-parseInt(String(I.size||0),10))*g;if(i==="uploaded")return String(x.uploaded??x.created_at??"").localeCompare(String(I.uploaded??I.created_at??""))*g;const a=x.title||x.name||x.file_code||"",o=I.title||I.name||I.file_code||"";return a.localeCompare(o)*g}),f}),bt=pe(()=>[...st(),...St()]),tt=pe(()=>bt().length),Ue=pe(()=>Math.max(1,Math.ceil(tt()/$()))),Ke=pe(()=>Math.min(Math.max(1,V()),Ue())),Ct=pe(()=>(Ke()-1)*$()),Tt=pe(()=>Math.min(Ct()+$(),tt())),xt=pe(()=>bt().slice(Ct(),Tt()));lt(()=>{V()>Ue()&&d(Ue())});const ht=n=>{p()===n?P(i=>i==="asc"?"desc":"asc"):(E(n),P(n==="name"?"asc":"desc")),d(1)},jt=n=>{k(n),d(1);try{localStorage.setItem("up_cloud_page_size",String(n))}catch{}},Ft=n=>{xe(i=>{const g=new Set(i);return g.has(n)?g.delete(n):g.add(n),g})},Pt=pe(()=>{const n=xt(),i=oe();return n.length>0&&n.every(g=>i.has(g._key||""))}),Bt=()=>{const n=xt(),i=Pt();xe(g=>{const f=new Set(g);return i?n.forEach(x=>f.delete(x._key||"")):n.forEach(x=>f.add(x._key||"")),f})},Qt=async()=>{const n=oe();if(n.size===0||je())return;const i=bt().filter(a=>n.has(a._key||""));if(i.length===0||!await nn({title:`Delete ${i.length} Selected Item(s)`,message:`Are you sure you want to permanently delete ${i.length} selected item(s) from ${l()}?`,confirmText:`Delete (${i.length})`,variant:"danger"}))return;Ze(!0);let f=0,x=0,I="";try{for(const a of i){const o=a._type==="folder"?`host/${l()}-deletefolder`:`host/${l()}-deletefile`,J=me(a),O=a._type==="folder"?{title:c(),folder_id:J,fld_id:J}:{title:c(),file_id:J},$e=await D.request(o,O,2e4);$e?.status==="ok"?f++:(x++,I||(I=$e?.message||"Delete failed"))}}finally{Ze(!1)}xe(new Set),Fe(),x>0?Q(`Deleted ${f} item(s), ${x} failed${I?` (${I})`:""}`):Q(`Deleted ${f} selected item(s)`)},Rt=(n,i)=>{n.preventDefault(),n.stopPropagation(),He({item:i,x:n.clientX,y:n.clientY})},zt=(n,i)=>{n.preventDefault(),n.stopPropagation();const g=n.currentTarget.getBoundingClientRect();He({item:i,x:g.left-180,y:g.bottom+6})},Ht=n=>{const i=me(n),g=Ce(n),f=nt(l(),n);T({mode:"cut",srcHostname:l(),srcAccountTitle:c(),fileId:i,fileName:g,downloadUrl:f,item:n}),navigator.clipboard?.writeText(i),Q(`Cut "${g}" — switch folder or host account and click Paste`)},Et=n=>{const i=me(n),g=Ce(n),f=nt(l(),n),x=n._type==="folder";T({mode:"copy",srcHostname:l(),srcAccountTitle:c(),isFolder:x,fileId:i,fileName:g,downloadUrl:f,item:n}),navigator.clipboard?.writeText(f||g),Q(x?`Copied folder "${g}" — switch to target host/folder and click Paste to sync`:`Copied "${g}" — switch folder or host account and click Paste`)},At=n=>{const i=h();if(!i)return;const g=n&&n._type==="folder"?me(n):Ee(),f=i.fileName||Ce(i.item),x=i.srcHostname||l(),I=x==="local",a=I?"Local File":x;if(i.isFolder&&!I){ge({text:`Copying folder "${f}" (${a} → ${c()||l()})...`,pct:5}),D.send("host/copyfolder",{mode:"copy",compare_mode:"size_mtime",delete_mode:"never",skip_existing:!0,src_hostname:x,src_title:i.srcAccountTitle??c(),src_folder_id:i.fileId||me(i.item),src_folder_name:f,dst_hostname:l(),dst_title:c(),dst_folder_id:g||""});return}ge({text:`${i.mode==="cut"?"Moving":"Copying"} "${f}" (${a} → ${c()||l()})...`,pct:5}),D.send("host/copyfile",{mode:i.mode||"copy",src_hostname:x,src_title:i.srcAccountTitle??(I?"Local Disk":c()),file_id:i.fileId||me(i.item),file_name:f,download_url:i.downloadUrl||(I?"":nt(x,i.item)),dst_hostname:l(),dst_title:c(),dst_folder_id:g||""})},Ut=(n,i)=>{if(!n||!i)return;const g=me(n),f=Ce(n);if(n._type==="folder"){ge({text:`Copying folder "${f}" (${l()} → ${i.serviceName||i.hostname})...`,pct:5}),D.send("host/copyfolder",{mode:"copy",compare_mode:"size_mtime",delete_mode:"never",skip_existing:!0,src_hostname:l(),src_title:c(),src_folder_id:g,src_folder_name:f,dst_hostname:i.hostname,dst_title:i.title||"",dst_folder_id:""});return}const x=nt(l(),n);ge({text:`Copying "${f}" (${l()} → ${i.serviceName||i.hostname})...`,pct:5}),D.send("host/copyfile",{mode:"copy",src_hostname:l(),src_title:c(),file_id:g,file_name:f,download_url:x,dst_hostname:i.hostname,dst_title:i.title||"",dst_folder_id:""})},Jt=async n=>{if(!n||n._type==="folder")return;const i=me(n),g=Ce(n),f=nt(l(),n);Q(`Sending "${g}" to Download Manager...`);try{const x=await D.request("host/download-to-local",{hostname:l(),title:c(),file_id:i,file_name:g,download_url:f},45e3);if(x?.status==="ok")Q(x.message||`Queued "${g}" in Download Manager`);else if(x?.status==="exists"){if(await nn({title:"File Already Exists",message:`"${g}" already exists in your Downloads folder. Re-download and overwrite it?`,confirmText:"Overwrite & Download",variant:"warning"})){const a=await D.request("host/download-to-local",{hostname:l(),title:c(),file_id:i,file_name:g,download_url:f,force:!0},45e3);a?.status==="ok"?Q(a.message||`Queued "${g}" in Download Manager`):yt({title:"Download Failed",message:a?.message||"Failed to enqueue download",variant:"error"})}}else{const I=x?.message||"Failed to start download";yt({title:/not supported/i.test(I)?"Cloud Download Not Supported":"Cloud Download Failed",message:I,variant:"error"})}}catch(x){yt({title:"Download Failed",message:x?.message||"Failed to send file to Download Manager",variant:"error"})}},Zt=(n,i)=>{const g=nt(l(),i),f=/^https?:\/\//i.test(g),x=me(i);if(n==="link"){if(!f){Q("No shareable link available for this item");return}navigator.clipboard?.writeText(g),Q("Share link copied to clipboard")}else if(n==="embed"){if(!f){Q("No embed URL available for this item");return}const I=`<iframe src="${g}" width="640" height="360" frameborder="0" allowfullscreen></iframe>`;navigator.clipboard?.writeText(I),Q("Embed HTML copied to clipboard")}else n==="id"?(navigator.clipboard?.writeText(x),Q(`Copied ID: ${x}`)):n==="open"&&(f?window.open(g,"_blank","noopener,noreferrer"):G(i))},Ot=n=>{const i=`${l()}:${me(n)}`;qe(g=>{const f=new Set(g);return f.has(i)?(f.delete(i),Q(`Removed "${Ce(n)}" from favorites`)):(f.add(i),Q(`Added "${Ce(n)}" to favorites`)),Pn(f),f})},Vt=n=>{n._type==="folder"?It(n):G(n)},qt=pe(()=>{const n=X();return n?.item?Le().has(`${l()}:${me(n.item)}`):!1}),Gt=pe(()=>Cr(Ke(),Ue()));return(()=>{var n=pr(),i=n.firstChild,g=i.firstChild,f=g.firstChild,x=f.firstChild,I=f.nextSibling,a=I.firstChild,o=I.nextSibling,J=o.firstChild,O=i.nextSibling,$e=O.firstChild,ye=$e.nextSibling,ze=ye.firstChild,De=O.nextSibling,de=De.firstChild,Me=de.firstChild,we=Me.firstChild,q=we.firstChild,fe=q.firstChild,at=q.nextSibling,We=at.firstChild;We.firstChild;var $t=at.nextSibling,dt=$t.nextSibling,Oe=dt.firstChild;Oe.firstChild;var Dt=dt.nextSibling,vt=Dt.firstChild;vt.firstChild;var vn=Dt.nextSibling,en=vn.firstChild;en.firstChild;var _n=Me.nextSibling;return t(g,r(C,{get when(){return e.onBack},get children(){var u=tr();return u.$$click=()=>e.onBack?.(),u}}),f),f.$$click=()=>Je(!0),t(f,()=>Y.cloudUpload("w-3.5 h-3.5"),x),I.$$click=()=>void Nt(),t(I,()=>Y.folder("w-3.5 h-3.5"),a),o.$$click=Fe,t(o,r(ll,{}),J),t(g,r(C,{get when(){return h()},children:u=>[(()=>{var z=fr(),K=z.firstChild,ne=K.firstChild,ie=ne.nextSibling,ce=ie.nextSibling,_e=ce.nextSibling;return _e.nextSibling,z.$$click=()=>At(null),t(z,()=>Y.copy("w-3.5 h-3.5"),K),t(K,()=>u().fileName,ie),t(K,(()=>{var he=Ne(()=>u().srcHostname==="local");return()=>he()?"Local File":u().srcHostname})(),_e),v(()=>Re(z,"title",`Paste "${u().fileName}" from ${u().srcHostname==="local"?"Local File":u().srcHostname} into this folder`)),z})(),(()=>{var z=ur();return z.$$click=()=>T(null),t(z,()=>Y.close("w-3 h-3")),z})()]}),null),t(i,r(C,{get when(){return c()},get children(){var u=nr(),z=u.firstChild,K=z.nextSibling,ne=K.nextSibling;return t(ne,c),u}}),null),t(n,r(C,{get when(){return j()},children:u=>(()=>{var z=gr(),K=z.firstChild,ne=K.firstChild,ie=ne.firstChild,ce=ie.nextSibling,_e=ne.nextSibling,he=_e.firstChild,Te=he.firstChild,ke=K.nextSibling,w=ke.firstChild;return t(ne,()=>Y.refresh("w-3.5 h-3.5 animate-spin"),ie),t(ce,()=>u().text),t(he,()=>Math.round(u().pct||0),Te),t(_e,r(C,{get when(){return ut()},children:Z=>(()=>{var Pe=mr();return Pe.$$click=()=>{D.send("host/copyfolder-cancel",{task_id:Z()}),Q("Canceling folder sync...")},Pe})()}),null),v(Z=>kt(w,`height:100%;width:${Math.max(4,Math.min(100,u().pct||5))}%;background:linear-gradient(90deg,#6366f1,#38bdf8);transition:width 0.25s ease;`,Z)),z})()}),O),t($e,r(Ie,{get each(){return le()},children:(u,z)=>(()=>{var K=xr(),ne=K.firstChild;return t(K,r(C,{get when(){return z()>0},get children(){var ie=br();return t(ie,r(bn,{})),ie}}),ne),ne.$$click=()=>Xt(z()),t(ne,r(C,{get when(){return z()===0},get children(){return r(ol,{})}}),null),t(ne,()=>u.name,null),v(()=>Ve(ne,`fm-crumb ${z()===le().length-1?"fm-crumb-active":""}`)),K})()})),t(ye,r(rl,{}),ze),ze.$$input=u=>{N(u.currentTarget.value),d(1)},t(n,r(C,{get when(){return oe().size>0},get children(){var u=lr(),z=u.firstChild,K=z.firstChild,ne=z.nextSibling,ie=ne.firstChild,ce=ie.firstChild,_e=ie.nextSibling;return t(z,()=>oe().size,K),ie.$$click=()=>void Qt(),t(ie,()=>Y.trash("w-3.5 h-3.5"),ce),t(ce,()=>je()?"Deleting...":"Delete Selected"),_e.$$click=()=>xe(new Set),v(he=>{var Te=je(),ke=je();return Te!==he.e&&(ie.disabled=he.e=Te),ke!==he.t&&(_e.disabled=he.t=ke),he},{e:void 0,t:void 0}),u}}),De),t(n,r(C,{get when(){return ue()},get children(){var u=rr(),z=u.firstChild,K=z.nextSibling,ne=K.nextSibling;return t(z,()=>Y.alertTriangle("w-4 h-4")),t(K,ue),ne.$$click=Fe,u}}),De),fe.addEventListener("change",Bt),We.$$click=()=>ht("name"),t(We,r(Yt,{}),null),Oe.$$click=()=>ht("views"),t(Oe,r(Yt,{}),null),vt.$$click=()=>ht("uploaded"),t(vt,r(Yt,{}),null),en.$$click=()=>ht("size"),t(en,r(Yt,{}),null),t(_n,r(C,{get when(){return!m()},get fallback(){return r(Ie,{each:[1,2,3,4,5,6,7],children:()=>r(ul,{})})},get children(){return r(C,{get when(){return bt().length>0||ue()},get fallback(){return(()=>{var u=hr(),z=u.firstChild,K=z.firstChild,ne=K.firstChild,ie=ne.nextSibling,ce=ie.nextSibling;return t(ne,()=>Y.folderOpen("w-8 h-8")),t(ie,()=>be().trim()?"No items match your search":"This folder is empty"),t(ce,()=>be().trim()?"Try a different search term or clear the filter":"No files or folders found here"),u})()},get children(){return r(Ie,{get each(){return xt()},children:u=>{const z=u._key||"",K=()=>Le().has(`${l()}:${me(u)}`),ne=()=>X()?.item?._key===z,ie=()=>oe().has(z);return r(C,{get when(){return u._type==="folder"},get fallback(){return(()=>{var ce=vr(),_e=ce.firstChild,he=_e.firstChild,Te=_e.nextSibling,ke=Te.firstChild,w=ke.nextSibling,Z=Te.nextSibling,Pe=Z.firstChild,Xe=Z.nextSibling,Se=Xe.nextSibling,tn=Se.nextSibling;return ce.$$contextmenu=Be=>Rt(Be,u),he.addEventListener("change",()=>Ft(z)),t(ke,r(nl,{})),w.$$click=()=>G(u),t(w,()=>u.title||u.name||u.file_code),t(Te,r(C,{get when(){return K()},get children(){var Be=un();return t(Be,()=>Y.star("w-3 h-3 text-amber-400 fill-amber-400")),Be}}),null),Pe.$$click=Be=>zt(Be,u),t(Xe,()=>parseInt(String(u.views||0),10).toLocaleString()),t(Se,()=>Dn(u.uploaded??u.created_at)),t(tn,()=>{const Be=Number(u.size||0);if(Be>0)return ct(Be);const Kt=Number(u.length||0);return Kt>0?zn(Kt):"—"}),v(()=>Ve(ce,`fm-row ${ie()||ne()?"fm-row-selected":""}`)),v(()=>he.checked=ie()),ce})()},get children(){var ce=$r(),_e=ce.firstChild,he=_e.firstChild,Te=_e.nextSibling,ke=Te.firstChild,w=ke.firstChild,Z=w.nextSibling,Pe=Te.nextSibling,Xe=Pe.firstChild;return ce.$$contextmenu=Se=>Rt(Se,u),he.addEventListener("change",()=>Ft(z)),ke.$$click=()=>It(u),t(w,r(tl,{})),t(Z,()=>u.name),t(ke,r(C,{get when(){return K()},get children(){var Se=un();return t(Se,()=>Y.star("w-3 h-3 text-amber-400 fill-amber-400")),Se}}),null),Xe.$$click=Se=>zt(Se,u),v(()=>Ve(ce,`fm-row ${ie()||ne()?"fm-row-selected":""}`)),v(()=>he.checked=ie()),ce}})}})}})}})),t(De,r(C,{get when(){return Ne(()=>!m())()&&(tt()>0||F()&&R())},get children(){var u=dr(),z=u.firstChild,K=z.nextSibling,ne=K.firstChild,ie=ne.nextSibling,ce=ie.nextSibling,_e=ce.nextSibling,he=K.nextSibling,Te=he.firstChild,ke=Te.nextSibling;return t(z,r(C,{get when(){return tt()>0},get fallback(){return _r()},get children(){return["Showing ",(()=>{var w=or(),Z=w.firstChild;return t(w,()=>Ct()+1,Z),t(w,Tt,null),w})()," of"," ",(()=>{var w=ir();return t(w,()=>tt().toLocaleString()),w})(),(()=>{var w=sr(),Z=w.firstChild,Pe=Z.nextSibling,Xe=Pe.nextSibling,Se=Xe.nextSibling,tn=Se.nextSibling,Be=tn.nextSibling,Kt=Be.nextSibling,sn=Kt.nextSibling;return sn.nextSibling,t(w,()=>st().length,Pe),t(w,()=>st().length===1?"folder":"folders",Se),t(w,()=>St().length,Be),t(w,()=>St().length===1?"file":"files",sn),w})()]}})),ne.$$click=()=>d(1),ie.$$click=()=>d(w=>Math.max(1,w-1)),t(K,r(Ie,{get each(){return Gt()},children:w=>r(C,{when:typeof w=="number",get fallback(){return(()=>{var Z=wr();return t(Z,w),Z})()},get children(){var Z=yr();return Z.$$click=()=>d(w),t(Z,w),v(()=>Ve(Z,`fm-page-btn ${w===Ke()?"fm-page-btn-active":""}`)),Z}})}),ce),ce.$$click=()=>d(w=>Math.min(Ue(),w+1)),_e.$$click=()=>d(Ue()),t(he,r(C,{get when(){return Ne(()=>!!F())()&&R()},get children(){var w=ar();return w.$$click=gt,t(w,()=>se()?"Loading more...":"Load More"),v(()=>w.disabled=se()),w}}),Te),ke.addEventListener("change",w=>jt(Number(w.currentTarget.value)||25)),t(ke,r(Ie,{each:[10,25,50,100,200],children:w=>(()=>{var Z=kr();return Z.value=w,t(Z,w),v(()=>Z.selected=$()===w),Z})()})),v(w=>{var Z=Ke()<=1,Pe=Ke()<=1,Xe=Ke()>=Ue(),Se=Ke()>=Ue();return Z!==w.e&&(ne.disabled=w.e=Z),Pe!==w.t&&(ie.disabled=w.t=Pe),Xe!==w.a&&(ce.disabled=w.a=Xe),Se!==w.o&&(_e.disabled=w.o=Se),w},{e:void 0,t:void 0,a:void 0,o:void 0}),v(()=>ke.value=$()),u}}),null),t(n,r(C,{get when(){return ae()},get children(){var u=cr();return t(u,ae),u}}),null),t(n,r(wl,{get menuState(){return X()},get hostname(){return l()},get accountTitle(){return c()},get accounts(){return _()},get clipboardItem(){return h()},get isFavorite(){return qt()},onClose:()=>He(null),onCut:Ht,onCopy:Et,onPaste:At,onCopyToHost:Ut,onSyncFolderDialog:u=>ft(u),onDownloadToLocal:u=>void Jt(u),onRename:u=>Ge(u),onShareAction:Zt,onToggleFavorite:Ot,onPreview:Vt,onDelete:u=>void Lt(u)}),null),t(n,r(C,{get when(){return ot()},children:u=>r(Cl,{get item(){return u()},get hostname(){return l()},get accountTitle(){return c()},onClose:()=>Ge(null),onSuccess:z=>{Q(`Renamed to "${z}"`),Fe()}})}),null),t(n,r(C,{get when(){return M()},children:u=>r(Ml,{get item(){return u()},get hostname(){return l()},onClose:()=>G(null),onCopyToast:Q})}),null),t(n,r(C,{get when(){return Qe()},get children(){return r(El,{get hostname(){return l()},get accountTitle(){return c()},get currentFolderID(){return Ee()},onClose:()=>Je(!1),onComplete:Fe})}}),null),t(n,r(C,{get when(){return pt()},children:u=>r(er,{get srcFolder(){return u()},get srcHostname(){return l()},get srcAccountTitle(){return c()},get accounts(){return _()},onClose:()=>ft(null),onStarted:(z,K)=>{z&&it(z),ge({text:`Starting ${K}...`,pct:3}),Q(`Started ${K}`)},onSaved:z=>{Q(z)}})}),null),v(()=>ze.value=be()),v(()=>fe.checked=Pt()),n})()}rt(["click","input","contextmenu"]);var Fr=s("<button style=background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center>"),zr=s('<div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-5">'),Dr=s('<div class=fm-accounts-view><div class=fm-accounts-header><div><h1 class=fm-accounts-title><span class="inline-flex items-center gap-2"><span>Video Host Accounts</span></span><span class=fm-config-pill><span class=fm-config-dot></span> </span></h1><p class=fm-accounts-sub>Click any account to explore its remote files and folders.</p></div><div class=fm-accounts-search-bar><span class="inline-flex text-slate-500"></span><input type=text placeholder="Filter accounts by title..."class=fm-accounts-search-input>'),Mr=s('<div class="p-12 text-center text-slate-400 text-sm bg-[#0D1424] border border-slate-800/80 rounded-2xl"><svg class="animate-spin h-6 w-6 text-indigo-500 mx-auto mb-2"fill=none viewBox="0 0 24 24"><circle class=opacity-25 cx=12 cy=12 r=10 stroke=currentColor stroke-width=4></circle><path class=opacity-75 fill=currentColor d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><span>Loading host accounts from host.json...'),Ir=s('<div class="p-12 text-center text-slate-400 bg-[#0D1424] border border-slate-800/80 rounded-2xl"><div class="flex justify-center mb-2 text-slate-600"></div><h3 class="text-sm font-bold text-slate-100 mb-1">No accounts found</h3><p class="text-xs text-slate-500">'),Nr=s('<div class="group relative bg-[#0D1424] hover:bg-[#111A30] border border-slate-800/90 hover:border-indigo-500/50 rounded-2xl p-5 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-indigo-500/10 flex flex-col justify-between space-y-4"><div class="flex items-start justify-between gap-3"><div class="h-11 w-11 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-indigo-500/40 flex items-center justify-center transition-colors shadow-inner shrink-0"></div><span></span></div><div class="space-y-1 min-w-0"><h3 class="text-sm font-bold text-slate-100 group-hover:text-indigo-300 transition-colors truncate"></h3><p class="text-xs text-slate-400 font-mono truncate"> • Storage</p></div><div class="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs"><span class="text-slate-500 group-hover:text-slate-400 transition-colors font-medium">Remote Files</span><button type=button class="fm-acc-btn group-hover:bg-indigo-500 transition-all"><span>Open</span><span class="group-hover:translate-x-0.5 transition-transform">→');function Lr(){const e=l=>{Wt.value=l};return(()=>{var l=Dr(),c=l.firstChild,_=c.firstChild,h=_.firstChild,T=h.firstChild,le=T.firstChild,B=T.nextSibling,ve=B.firstChild,re=ve.nextSibling,H=_.nextSibling,W=H.firstChild,V=W.nextSibling;return t(T,()=>Y.folder("w-5 h-5 text-indigo-400"),le),t(B,()=>Mt.value.length,re),t(B,()=>Mt.value.length===1?"Account":"Accounts",null),t(W,()=>Y.search("w-3.5 h-3.5")),V.$$input=d=>{_t.value=d.currentTarget.value},t(H,r(C,{get when(){return _t.value},get children(){var d=Fr();return d.$$click=()=>{_t.value=""},t(d,()=>Y.close("w-3.5 h-3.5")),d}}),null),t(l,r(C,{get when(){return!kn.value},get fallback(){return Mr()},get children(){return r(C,{get when(){return dn.value.length>0},get fallback(){return(()=>{var d=Ir(),$=d.firstChild,k=$.nextSibling,p=k.nextSibling;return t($,()=>Y.folderOpen("w-10 h-10")),t(p,(()=>{var E=Ne(()=>!!_t.value);return()=>E()?`No account matched "${_t.value}".`:"No accounts configured in host.json yet. Add accounts in Host Manager."})()),d})()},get children(){var d=zr();return t(d,r(Ie,{get each(){return dn.value},children:$=>(()=>{var k=Nr(),p=k.firstChild,E=p.firstChild,A=E.nextSibling,P=p.nextSibling,m=P.firstChild,U=m.nextSibling,se=U.firstChild,b=P.nextSibling,R=b.firstChild,S=R.nextSibling;return k.$$click=()=>e($),t(E,(()=>{var F=Ne(()=>typeof $.emoji=="function");return()=>F()?$.emoji("w-6 h-6"):Y.folder("w-6 h-6 text-indigo-400")})()),t(A,()=>$.serviceName),t(m,()=>$.title||$.label),t(U,()=>$.serviceName,se),S.$$click=F=>{F.stopPropagation(),e($)},v(F=>{var ee=`Click to view files and folders for ${$.title||$.label}`,ue=`fm-acc-badge fm-badge-${$.hostname}`,te=$.title||$.label;return ee!==F.e&&Re(k,"title",F.e=ee),ue!==F.t&&Ve(A,F.t=ue),te!==F.a&&Re(m,"title",F.a=te),F},{e:void 0,t:void 0,a:void 0}),k})()})),d}})}}),null),v(()=>V.value=_t.value),l})()}rt(["input","click"]);var jr=s("<div class=bg-[#0B0F19] style=height:100%;display:flex;flex-direction:column;min-height:100%;overflow-y:auto><style>"),Pr=s('<div class=fm-detail-header><div style=display:flex;align-items:center;gap:12px><button class=fm-back-btn title="Back to accounts table list">← Back to Accounts</button><div style=display:flex;align-items:center;gap:8px><span style=display:inline-flex;align-items:center;color:#818cf8></span><h2 style=font-size:15px;font-weight:800;color:#f8fafc;margin:0></h2><span></span></div></div><div style=display:flex;align-items:center;gap:10px><span style=font-size:11px;color:#94a3b8;font-weight:600>Switch Account:</span><select class=fm-account-selector>'),Br=s("<div style=flex:1;overflow:auto>"),Rr=s("<option> (<!>)");function Ur(){on(()=>{Sn()});const e=c=>{Tn(c)},l=()=>{Wt.value=null};return(()=>{var c=jr(),_=c.firstChild;return t(_,Fn),t(c,r(C,{get when(){return Wt.value},keyed:!0,get fallback(){return r(an,{name:"AccountsDirectory",variant:"inline",get children(){return r(Lr,{})}})},children:h=>[(()=>{var T=Pr(),le=T.firstChild,B=le.firstChild,ve=B.nextSibling,re=ve.firstChild,H=re.nextSibling,W=H.nextSibling,V=le.nextSibling,d=V.firstChild,$=d.nextSibling;return B.$$click=l,t(re,(()=>{var k=Ne(()=>typeof h.emoji=="function");return()=>k()?h.emoji("w-4 h-4"):h.emoji})()),t(H,()=>h.title||h.label),t(W,()=>h.serviceName),$.addEventListener("change",k=>{const p=Mt.value.find(E=>E.key===k.currentTarget.value);p&&(Wt.value=p)}),t($,r(Ie,{get each(){return Mt.value},children:k=>(()=>{var p=Rr(),E=p.firstChild,A=E.nextSibling;return A.nextSibling,t(p,()=>k.title||k.label,E),t(p,()=>k.serviceName,A),v(()=>p.selected=k.key===h.key),v(()=>p.value=k.key),p})()})),v(()=>Ve(W,`fm-acc-badge fm-badge-${h.hostname}`)),v(()=>$.value=h.key),T})(),(()=>{var T=Br();return t(T,r(an,{get name(){return`CloudExplorer:${h.hostname}`},get resetKey(){return h.key},variant:"inline",get children(){return r(Tr,{get hostname(){return h.hostname},get accountTitle(){return h.title},get accounts(){return Mt.value},get clipboardItem(){return Cn.value},setClipboardItem:e})}})),T})()]}),null),c})()}rt(["click"]);export{Ur as VideoFileManager,Ur as VideoFileManagerPage,Ur as default};
