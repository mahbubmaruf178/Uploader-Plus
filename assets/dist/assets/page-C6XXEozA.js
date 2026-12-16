import{t as r,f as _,v as Mt,c as k,b as ge,e as n,q as ut,k as Dt,S,i as e,F as Le,m as Ge,g as _e,s as Re,r as ul,h as gt,o as il,A as gl,l as bl}from"./vendor-solid-CXvCTU3Q.js";import{I as X,h as L,k as wl,e as zt,l as kl,m as nl,g as ml,E as al}from"./index-BptmDHRU.js";import{c as Cl,a as Sl,r as dt,b as je,d as ze,f as _t,e as Tl,g as ol,h as Fl,i as zl}from"./helpers-B2W8r-AL.js";import{a as pt,b as Lt,f as Yt,c as rl,d as ft,e as ct,g as dl,l as Dl,h as Wt,i as xl,j as Ml,k as Il,s as Nl}from"./signals-CCOS5Mmw.js";const Pl=`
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
`;var jl=r('<svg width=16 height=16 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z">'),Ll=r('<svg width=16 height=16 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polygon points="23 7 16 1 2 1 2 23 23 23 23 7"></polygon><polyline points="16 1 16 8 23 8"></polyline><line x1=8 y1=13 x2=16 y2=13></line><line x1=8 y1=17 x2=16 y2=17>'),Rl=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10">'),Hl=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><circle cx=11 cy=11 r=8></circle><line x1=21 y1=21 x2=16.65 y2=16.65>'),El=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22">'),Bl=r('<svg width=12 height=12 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2.5 stroke-linecap=round stroke-linejoin=round><polyline points="9 18 15 12 9 6">'),Ul=r('<svg width=11 height=11 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round><line x1=12 y1=5 x2=12 y2=19></line><polyline points="19 12 12 19 5 12">'),Al=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><circle cx=6 cy=6 r=3></circle><circle cx=6 cy=18 r=3></circle><line x1=20 y1=4 x2=8.12 y2=15.88></line><line x1=14.47 y1=14.48 x2=20 y2=20></line><line x1=8.12 y1=8.12 x2=12 y2=12>'),Ol=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><rect x=9 y=9 width=13 height=13 rx=2 ry=2></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1">'),Vl=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x=8 y=2 width=8 height=4 rx=1 ry=1>'),Gl=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z">'),Ql=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71">'),Kl=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx=12 cy=12 r=3>'),Yl=r('<svg width=14 height=14 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1=10 y1=11 x2=10 y2=17></line><line x1=14 y1=11 x2=14 y2=17>'),Wl=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1=10 y1=14 x2=21 y2=3>'),ql=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18">'),Xl=r('<svg width=13 height=13 viewBox="0 0 24 24"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round><line x1=4 y1=9 x2=20 y2=9></line><line x1=4 y1=15 x2=20 y2=15></line><line x1=10 y1=3 x2=8 y2=21></line><line x1=16 y1=3 x2=14 y2=21>');const Jl=()=>jl(),Zl=()=>Ll(),en=()=>Rl(),tn=()=>Hl(),ln=()=>El(),hl=()=>Bl(),Kt=()=>Ul(),nn=()=>Al(),cl=()=>Ol(),rn=()=>Vl(),vl=()=>Gl(),pl=()=>Ql(),$l=()=>Kl(),on=()=>Yl(),_l=()=>Wl(),sn=()=>ql(),an=()=>Xl();var dn=r('<tr class=fm-row><td class="fm-td fm-td-check"><div class=fm-skel style=width:14px;height:14px;border-radius:3px></div></td><td class="fm-td fm-td-name"><div style=display:flex;align-items:center;gap:10px><div class=fm-skel style=width:16px;height:16px;border-radius:3px;flex-shrink:0></div><div class=fm-skel></div></div></td><td class=fm-td><div class=fm-skel style=width:50px;height:13px></div></td><td class=fm-td><div class=fm-skel style=width:80px;height:13px></div></td><td class=fm-td><div class=fm-skel style=width:55px;height:13px>');function cn(){const l=40+Math.random()*30|0;return(()=>{var a=dn(),y=a.firstChild,D=y.nextSibling,z=D.firstChild,B=z.firstChild,oe=B.nextSibling;return _(V=>Mt(oe,`width:${l}%;height:13px`,V)),a})()}var pn=r('<div role=menu aria-label="Context Menu"class=pr-cm-root><div class=pr-cm-group-label>Edit'),fl=r("<div role=separator class=pr-cm-separator>"),fn=r("<span class=pr-cm-submenu-arrow>"),un=r('<div role=menu aria-label="Copy to Host submenu"style=max-height:280px;overflow-y:auto;min-width:225px><div class=pr-cm-group-label>Target Host Account'),gn=r("<div role=menuitem tabindex=-1><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>"),bn=r('<div role=menuitem class=pr-cm-item><span class="pr-cm-item-icon inline-flex"></span><span class=pr-cm-item-label style=overflow:hidden;text-overflow:ellipsis> <span style=color:#64748b;font-size:11px>(<!>)'),mn=r("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy Share Link"),xn=r("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy Embed HTML"),hn=r("<div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Open in New Tab"),vn=r('<div role=menu aria-label="Share submenu"><div role=menuitem class=pr-cm-item><span class=pr-cm-item-icon></span><span class=pr-cm-item-label>Copy <!> ID');function $n(l){let a;const[y,D]=k(-1),[z,B]=k(null),oe=ge(()=>l.menuState?.item||null),V=()=>l.menuState?.x??0,ke=()=>l.menuState?.y??0,te=ge(()=>(l.accounts||[]).filter(c=>!(c.hostname===l.hostname&&(c.title||"")===(l.accountTitle||"")))),K=ge(()=>{const c=oe();if(!c)return[];const I=l.clipboardItem,h=te(),s=Cl(l.hostname),Q=Sl(l.hostname),w=(l.hostname||"").toLowerCase().trim()==="telegram",p=[{kind:"action",id:"cut",label:"Cut",icon:()=>n(nn,{}),disabled:c._type==="folder",run:()=>{l.onCut(c),l.onClose()}}];return(c._type!=="folder"||s)&&p.push({kind:"action",id:"copy",label:c._type==="folder"?"Copy Folder (Sync)":"Copy",icon:()=>n(cl,{}),disabled:!1,run:()=>{l.onCopy(c),l.onClose()}}),p.push({kind:"action",id:"paste",label:I?`Paste (${I.mode==="cut"?"Move":"Copy"} from ${I.srcHostname==="local"?"Local File":I.srcHostname||l.hostname})`:"Paste",icon:()=>n(rn,{}),disabled:!I,run:()=>{I&&(l.onPaste(c),l.onClose())}}),c._type==="folder"&&s&&l.onSyncFolderDialog&&p.push({kind:"action",id:"sync_folder_dialog",label:"Sync Folder (Options)...",icon:()=>X.refresh("w-3.5 h-3.5"),disabled:!1,run:()=>{l.onSyncFolderDialog?.(c),l.onClose()}}),h.length>0&&l.onCopyToHost&&(c._type!=="folder"||s)&&p.push({kind:"action",id:"copy_to_host",label:c._type==="folder"?"Sync Folder to Host":"Copy to Host",icon:()=>n(cl,{}),hasSubmenu:!0,submenuType:"copy_to_host",disabled:!1,run:()=>B("copy_to_host")}),c._type!=="folder"&&Q&&l.onDownloadToLocal&&p.push({kind:"action",id:"download_to_local",label:w?"Download to Local (MTProto)":"Download to Local (Multi-Seg)",icon:()=>X.download("w-3.5 h-3.5"),disabled:!1,run:()=>{l.onDownloadToLocal?.(c),l.onClose()}}),p.push({kind:"action",id:"rename",label:"Rename",icon:()=>n(vl,{}),disabled:!1,run:()=>{l.onRename(c),l.onClose()}},{kind:"separator"},{kind:"action",id:"share",label:"Share",icon:()=>n(pl,{}),hasSubmenu:!0,submenuType:"share",disabled:!1,run:()=>B("share")},{kind:"action",id:"preview",label:c._type==="folder"?"Open Folder":"Preview",icon:()=>n($l,{}),disabled:!1,run:()=>{l.onPreview(c),l.onClose()}},{kind:"separator"},{kind:"action",id:"delete",label:"Delete",icon:()=>n(on,{}),danger:!0,disabled:!1,run:()=>{l.onDelete(c),l.onClose()}}),p}),le=ge(()=>K().map((c,I)=>c.kind==="action"&&!c.disabled?I:-1).filter(c=>c!==-1));ut(()=>{if(!oe()){D(-1),B(null);return}const I=h=>{const s=le(),Q=K(),w=y();if(h.key==="Escape"){h.preventDefault(),l.onClose();return}if(h.key==="ArrowDown"&&s.length>0)h.preventDefault(),D(p=>{const u=s.indexOf(p);return s[(u+1)%s.length]});else if(h.key==="ArrowUp"&&s.length>0)h.preventDefault(),D(p=>{const u=s.indexOf(p);return s[(u-1+s.length)%s.length]});else if(h.key==="ArrowRight"){const p=Q[w];p&&p.kind==="action"&&p.hasSubmenu&&p.submenuType&&(h.preventDefault(),B(p.submenuType))}else if(h.key==="ArrowLeft")z()&&(h.preventDefault(),B(null));else if(h.key==="Enter"||h.key===" "){const p=Q[w];w>=0&&p&&p.kind==="action"&&!p.disabled&&(h.preventDefault(),p.run())}};window.addEventListener("keydown",I),Dt(()=>window.removeEventListener("keydown",I))});const G=ge(()=>{const h=typeof window<"u"?window.innerWidth:1280,s=typeof window<"u"?window.innerHeight:800,Q=Math.max(8,Math.min(V(),h-228-12)),w=Math.max(8,Math.min(ke(),s-368-12)),p=Q+228+230>h,u=w+280>s;return{clampedX:Q,clampedY:w,flipSubmenuLeft:p,flipSubmenuUp:u}});return n(S,{get when(){return oe()},children:c=>(()=>{var I=pn();I.firstChild,I.$$contextmenu=s=>s.preventDefault(),I.$$click=s=>s.stopPropagation();var h=a;return typeof h=="function"?ul(h,I):a=I,e(I,n(Le,{get each(){return K()},children:(s,Q)=>{if(s.kind==="separator")return fl();const w=()=>y()===Q(),p=()=>!!(s.hasSubmenu&&z()===s.submenuType);return(()=>{var u=gn(),N=u.firstChild,Y=N.nextSibling;return u.$$click=f=>{f.stopPropagation(),s.disabled||s.run()},u.addEventListener("mouseenter",()=>{D(Q()),s.hasSubmenu&&s.submenuType?B(s.submenuType):B(null)}),e(N,()=>s.icon()),e(Y,()=>s.label),e(u,n(S,{get when(){return s.hasSubmenu},get children(){var f=fn();return e(f,n(hl,{})),f}}),null),e(u,n(S,{get when(){return Ge(()=>s.submenuType==="copy_to_host")()&&p()},get children(){var f=un();return f.firstChild,f.$$click=M=>M.stopPropagation(),e(f,n(Le,{get each(){return te()},children:M=>(()=>{var g=bn(),U=g.firstChild,W=U.nextSibling,pe=W.firstChild,Z=pe.nextSibling,ce=Z.firstChild,H=ce.nextSibling;return H.nextSibling,g.$$click=ne=>{ne.stopPropagation(),l.onCopyToHost?.(c(),M),l.onClose()},e(U,(()=>{var ne=Ge(()=>typeof M.emoji=="function");return()=>ne()?M.emoji("w-3.5 h-3.5"):X.cloud("w-3.5 h-3.5")})()),e(W,()=>M.title||M.label,pe),e(Z,()=>M.serviceName,H),g})()}),null),_(()=>_e(f,`pr-cm-submenu ${G().flipSubmenuLeft?"pr-cm-submenu-left":""} ${G().flipSubmenuUp?"pr-cm-submenu-up":""}`)),f}}),null),e(u,n(S,{get when(){return Ge(()=>s.submenuType==="share")()&&p()},get children(){return(()=>{const f=dt(l.hostname,c()),M=c()._type!=="folder"&&/^https?:\/\//i.test(f);return(()=>{var g=vn(),U=g.firstChild,W=U.firstChild,pe=W.nextSibling,Z=pe.firstChild,ce=Z.nextSibling;return ce.nextSibling,g.$$click=H=>H.stopPropagation(),e(g,n(S,{when:M,get children(){return[(()=>{var H=mn(),ne=H.firstChild;return H.$$click=()=>{l.onShareAction("link",c()),l.onClose()},e(ne,n(pl,{})),H})(),(()=>{var H=xn(),ne=H.firstChild;return H.$$click=()=>{l.onShareAction("embed",c()),l.onClose()},e(ne,n(sn,{})),H})()]}}),U),U.$$click=()=>{l.onShareAction("id",c()),l.onClose()},e(W,n(an,{})),e(pe,()=>c()._type==="folder"?"Folder":"File",ce),e(g,n(S,{when:M,get children(){return[fl(),(()=>{var H=hn(),ne=H.firstChild;return H.$$click=()=>{l.onShareAction("open",c()),l.onClose()},e(ne,n(_l,{})),H})()]}}),null),_(()=>_e(g,`pr-cm-submenu ${G().flipSubmenuLeft?"pr-cm-submenu-left":""} ${G().flipSubmenuUp?"pr-cm-submenu-up":""}`)),g})()})()}}),null),_(f=>{var M=s.disabled?"true":"false",g=s.hasSubmenu?"true":void 0,U=s.hasSubmenu?p()?"true":"false":void 0,W=`pr-cm-item ${s.danger?"pr-cm-item-danger":""} ${s.disabled?"pr-cm-item-disabled":""} ${w()?"pr-cm-item-focused":""}`;return M!==f.e&&Re(u,"aria-disabled",f.e=M),g!==f.t&&Re(u,"aria-haspopup",f.t=g),U!==f.a&&Re(u,"aria-expanded",f.a=U),W!==f.o&&_e(u,f.o=W),f},{e:void 0,t:void 0,a:void 0,o:void 0}),u})()}}),null),_(s=>Mt(I,`left:${G().clampedX}px;top:${G().clampedY}px;`,s)),I})()})}gt(["click","contextmenu"]);var _n=r('<div style="background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);color:#fca5a5;padding:10px 12px;border-radius:8px;font-size:12px;display:flex;align-items:center;gap:6px"><span style=display:inline-flex;color:#f87171></span><span>'),yn=r('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px><form style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;width:100%;max-width:440px;padding:22px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.65);display:flex;flex-direction:column;gap:16px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div style=display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700><span style=color:#818cf8></span><span>Rename </span></div><button type=button style=background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center></button></div><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>New Name</label><input type=text autofocus style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #334155;border-radius:10px;color:#f8fafc;font-size:13px;outline:none"></div><div style=display:flex;justify-content:flex-end;gap:8px;padding-top:4px><button type=button style="padding:8px 16px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer">Cancel</button><button type=submit>');function wn(l){const[a,y]=k(je(l.item)),[D,z]=k(!1),[B,oe]=k("");let V;il(()=>{V?.focus()}),ut(()=>{y(je(l.item))}),ut(()=>{const K=l.item._type==="folder"?"host/renamefolder":"host/renamefile",le=G=>{z(!1),G&&G.status==="ok"?(l.onSuccess(a().trim()),l.onClose()):oe(G?.message||"Rename failed")};L.on(K,le),Dt(()=>L.off(K,le))});const ke=te=>{te?.preventDefault?.();const K=a().trim(),le=je(l.item);if(!K){oe("Name cannot be empty");return}if(K===le){l.onClose();return}z(!0),oe("");const G=ze(l.item);l.item._type==="folder"?L.send("host/renamefolder",{hostname:l.hostname,title:l.accountTitle,folder_id:G,name:K}):L.send("host/renamefile",{hostname:l.hostname,title:l.accountTitle,file_id:G,name:K})};return(()=>{var te=yn(),K=te.firstChild,le=K.firstChild,G=le.firstChild,c=G.firstChild,I=c.nextSibling;I.firstChild;var h=G.nextSibling,s=le.nextSibling,Q=s.firstChild,w=Q.nextSibling,p=s.nextSibling,u=p.firstChild,N=u.nextSibling;te.$$click=()=>l.onClose(),K.$$click=f=>f.stopPropagation(),K.addEventListener("submit",ke),e(c,n(vl,{})),e(I,()=>l.item._type==="folder"?"Folder":"File",null),h.$$click=()=>l.onClose(),e(h,()=>X.close("w-4 h-4")),e(K,n(S,{get when(){return B()},get children(){var f=_n(),M=f.firstChild,g=M.nextSibling;return e(M,()=>X.alertTriangle("w-4 h-4")),e(g,B),f}}),s),w.$$input=f=>y(f.currentTarget.value);var Y=V;return typeof Y=="function"?ul(Y,w):V=w,u.$$click=()=>l.onClose(),e(N,()=>D()?"Saving...":"Rename"),_(f=>{var M=D(),g=D(),U=D(),W=`padding:8px 18px;background:#4f46e5;border:none;border-radius:8px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${D()?.6:1};`;return M!==f.e&&(w.disabled=f.e=M),g!==f.t&&(u.disabled=f.t=g),U!==f.a&&(N.disabled=f.a=U),f.o=Mt(N,W,f.o),f},{e:void 0,t:void 0,a:void 0,o:void 0}),_(()=>w.value=a()),te})()}gt(["click","input"]);var kn=r('<div style="border-radius:10px;overflow:hidden;border:1px solid #1e293b;background:#090d16;max-height:240px;display:flex;align-items:center;justify-content:center"><img style=width:100%;height:auto;max-height:240px;object-fit:cover>'),Cn=r('<a target=_blank rel="noopener noreferrer"style="background:#4f46e5;color:#fff;padding:5px 12px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:4px"><span>Open'),Sn=r('<div style="display:flex;align-items:center;gap:8px;background:#090d16;border:1px solid #1e293b;padding:10px 12px;border-radius:10px;font-family:monospace;font-size:12px"><span style=color:#38bdf8;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap></span><button style="background:#334155;border:none;color:#f8fafc;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer">Copy'),Tn=r('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;z-index:10000;padding:16px><div style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:560px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.7);display:flex;flex-direction:column;gap:16px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div style=display:flex;align-items:center;gap:10px;min-width:0><span style=color:#818cf8;flex-shrink:0></span><h3 style=font-size:15px;font-weight:700;margin:0;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap></h3></div><button style=background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center></button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;font-size:12px"><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Provider</div><div style=color:#f1f5f9;font-weight:600;margin-top:2px></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Size</div><div style=color:#f1f5f9;font-family:monospace;margin-top:2px></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>File / Folder ID</div><div style=color:#a5b4fc;font-family:monospace;margin-top:2px;word-break:break-all></div></div><div><div style=color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase>Uploaded</div><div style=color:#f1f5f9;font-family:monospace;margin-top:2px></div></div></div><div style=display:flex;justify-content:flex-end><button style="padding:8px 18px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#e2e8f0;font-size:12px;font-weight:600;cursor:pointer">Close');function Fn(l){return n(S,{get when(){return l.item},children:a=>{const y=()=>je(a()),D=()=>ze(a()),z=()=>dt(l.hostname,a()),B=()=>a().single_img||a().splash_img||a().thumb||"",oe=()=>parseInt(String(a().size||a().length||0),10),V=()=>a().uploaded||(a().created_at?Tl(a().created_at):"—"),ke=()=>/^https?:\/\//i.test(z());return(()=>{var te=Tn(),K=te.firstChild,le=K.firstChild,G=le.firstChild,c=G.firstChild,I=c.nextSibling,h=G.nextSibling,s=le.nextSibling,Q=s.firstChild,w=Q.firstChild,p=w.nextSibling,u=Q.nextSibling,N=u.firstChild,Y=N.nextSibling,f=u.nextSibling,M=f.firstChild,g=M.nextSibling,U=f.nextSibling,W=U.firstChild,pe=W.nextSibling,Z=s.nextSibling,ce=Z.firstChild;return te.$$click=()=>l.onClose(),K.$$click=H=>H.stopPropagation(),e(c,n($l,{})),e(I,y),h.$$click=()=>l.onClose(),e(h,()=>X.close("w-4 h-4")),e(K,n(S,{get when(){return B()},get children(){var H=kn(),ne=H.firstChild;return _(me=>{var b=B(),fe=y();return b!==me.e&&Re(ne,"src",me.e=b),fe!==me.t&&Re(ne,"alt",me.t=fe),me},{e:void 0,t:void 0}),H}}),s),e(p,()=>l.hostname),e(Y,()=>_t(oe())),e(g,()=>D()||"—"),e(pe,V),e(K,n(S,{get when(){return z()},get children(){var H=Sn(),ne=H.firstChild,me=ne.nextSibling;return e(ne,z),me.$$click=()=>{navigator.clipboard.writeText(z()),l.onCopyToast&&l.onCopyToast("Copied share link to clipboard")},e(H,n(S,{get when(){return ke()},get children(){var b=Cn();return b.firstChild,e(b,n(_l,{}),null),_(()=>Re(b,"href",z())),b}}),null),H}}),Z),ce.$$click=()=>l.onClose(),te})()}})}gt(["click"]);var zn=r('<div style="background:rgba(244,63,94,0.1);border:1px solid rgba(244,63,94,0.3);color:#fda4af;padding:12px;border-radius:10px;font-size:12px;display:flex;align-items:center;gap:8px"><span style=display:inline-flex;color:#fb7185></span> <span>'),Dn=r('<div style="display:flex;align-items:center;gap:8px;background:rgba(0,0,0,0.3);padding:8px 12px;border-radius:8px;font-family:monospace;word-break:break-all"><a target=_blank style=color:#38bdf8;text-decoration:underline;flex:1></a><button style="background:#3b82f6;border:none;color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer;font-weight:600">Copy'),Mn=r('<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);color:#6ee7b7;padding:14px;border-radius:12px;font-size:12px;display:flex;flex-direction:column;gap:8px"><div style=display:flex;align-items:center;gap:6px;font-weight:700><span style=display:inline-flex;color:#34d399></span><span>Upload Successful!'),In=r('<select style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none;margin-bottom:8px">'),Nn=r("<button>"),Pn=r('<div style=position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:999;padding:16px><div style="background:#0D1424;border:1px solid #1e293b;border-radius:16px;width:100%;max-width:540px;padding:24px;color:#f8fafc;box-shadow:0 25px 50px -12px rgba(0,0,0,0.5);display:flex;flex-direction:column;gap:18px"><div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px"><div><h3 style=font-size:16px;font-weight:700;margin:0;color:#fff;display:flex;align-items:center;gap:8px><span class="inline-flex items-center gap-1.5"> <span>Upload Video to </span></span></h3><p style="font-size:11px;color:#94a3b8;margin:2px 0 0 0">Stream local video file directly from server disk</p></div><button style=background:none;border:none;color:#94a3b8;cursor:pointer;padding:4px;display:inline-flex;align-items:center></button></div><div style=display:flex;flex-direction:column;gap:14px><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>Select Local Video File (<!> found)</label><input type=text placeholder="Or enter file path e.g. downloads/sample-video.mp4"style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none"></div><div><label style=display:block;font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px>Remote Folder ID (Optional)</label><input type=text placeholder="Root directory (or enter folder ID)"style="width:100%;padding:10px 12px;background:#090d16;border:1px solid #1e293b;border-radius:10px;color:#f1f5f9;font-size:12px;font-family:monospace;outline:none"></div></div><div style="display:flex;gap:10px;justify-content:flex-end;padding-top:8px;border-top:1px solid #1e293b"><button style="padding:10px 18px;background:#1e293b;border:none;border-radius:10px;color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer">'),jn=r("<option> (<!>)"),Ln=r('<div style="background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px"><div style=display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600><span style=color:#818cf8;display:flex;align-items:center;gap:6px><span class="inline-flex text-amber-400"></span><span>Streaming to <!>...</span></span><span style=color:#10b981;font-family:monospace;font-weight:700>%</span></div><div style=height:8px;background:#1e293b;border-radius:999px;overflow:hidden><div></div></div><div style=display:flex;justify-content:space-between;font-size:11px;font-family:monospace;color:#94a3b8><span>Speed: <strong style=color:#38bdf8></strong></span><span>Uploaded: <strong style=color:#f1f5f9> / ');function Rn(l){const[a,y]=k([]),[D,z]=k(""),[B,oe]=k(l.currentFolderID||""),[V,ke]=k(!1),[te,K]=k(null),[le,G]=k(null),[c,I]=k(null),[h,s]=k(null);ut(()=>{l.hostname;const u=g=>{g.status==="ok"&&g.files&&(y(g.files),g.files.length>0&&!D()&&z(g.files[0].path))};L.on("host/local-files",u),L.send("host/local-files",{});const N=g=>{const U=h();return!!(U&&g?.upload_id&&String(g.upload_id)===U)},Y=g=>{N(g)&&K({percent:Number(g.percent||0),uploaded:Number(g.uploaded||0),total:Number(g.total||0),speed:Number(g.speed||0)})},f=g=>{if(N(g)){ke(!1),s(null);const U=g.result;G(typeof U=="object"&&U!==null?U:{url:typeof U=="string"?U:""}),l.onComplete&&l.onComplete()}},M=g=>{N(g)&&(ke(!1),s(null),I(g.message||"Upload failed"))};L.on("host/upload-progress",Y),L.on("host/upload-complete",f),L.on("host/upload-error",M),Dt(()=>{L.off("host/local-files",u),L.off("host/upload-progress",Y),L.off("host/upload-complete",f),L.off("host/upload-error",M)})});const Q=()=>{if(!D().trim()){I("Please select or enter a valid local file path");return}const u=`vfm_up_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;s(u),ke(!0),I(null),G(null),K({percent:0,uploaded:0,total:0,speed:0}),L.send("host/upload",{upload_id:u,hostname:l.hostname,title:l.accountTitle||"",file_path:D().trim(),folder_id:B().trim()})},w=ge(()=>{const u=le();if(!u)return"";const N=u.url||u.watch_url||u.link||u.result?.url||u.result?.watch_url||u.result?.link;if(typeof N=="string"&&/^https?:\/\//i.test(N.trim()))return N.trim();const Y=u.filecode||u.file_code||u.result?.filecode||u.result?.file_id,f=(l.hostname||"").toLowerCase();if(Y){if(f==="streamtape")return`https://streamtape.com/v/${Y}`;if(f==="doodstream"||f==="dood")return`https://doodstream.com/d/${Y}`}return""}),p=ge(()=>wl(l.hostname||"doodstream"));return(()=>{var u=Pn(),N=u.firstChild,Y=N.firstChild,f=Y.firstChild,M=f.firstChild,g=M.firstChild,U=g.firstChild,W=U.nextSibling;W.firstChild;var pe=f.nextSibling,Z=Y.nextSibling,ce=Z.firstChild,H=ce.firstChild,ne=H.firstChild,me=ne.nextSibling;me.nextSibling;var b=H.nextSibling,fe=ce.nextSibling,xe=fe.firstChild,he=xe.nextSibling,De=Z.nextSibling,ie=De.firstChild;return e(g,()=>X.cloudUpload("w-4 h-4 text-indigo-400"),U),e(W,p,null),e(W,(()=>{var F=Ge(()=>!!l.accountTitle);return()=>F()?` · ${l.accountTitle}`:""})(),null),pe.$$click=()=>l.onClose(),e(pe,()=>X.close("w-4 h-4")),e(N,n(S,{get when(){return c()},get children(){var F=zn(),O=F.firstChild,re=O.nextSibling,T=re.nextSibling;return e(O,()=>X.alertTriangle("w-4 h-4")),e(T,c),F}}),Z),e(N,n(S,{get when(){return le()},get children(){var F=Mn(),O=F.firstChild,re=O.firstChild;return e(re,()=>X.checkCircle("w-4 h-4")),e(F,n(S,{get when(){return w()},get children(){var T=Dn(),R=T.firstChild,Ce=R.nextSibling;return e(R,w),Ce.$$click=()=>{navigator.clipboard.writeText(w()),zt({title:"Link Copied",message:"Video link copied to clipboard!",variant:"success"})},_(()=>Re(R,"href",w())),T}}),null),F}}),Z),e(H,()=>a().length,me),e(ce,n(S,{get when(){return a().length>0},get children(){var F=In();return F.addEventListener("change",O=>z(O.currentTarget.value)),e(F,n(Le,{get each(){return a()},children:O=>(()=>{var re=jn(),T=re.firstChild,R=T.nextSibling;return R.nextSibling,e(re,()=>O.name,T),e(re,()=>_t(O.size),R),_(()=>re.selected=D()===O.path),_(()=>re.value=O.path),re})()})),_(()=>F.disabled=V()),_(()=>F.value=D()),F}}),b),b.$$input=F=>z(F.currentTarget.value),he.$$input=F=>oe(F.currentTarget.value),e(Z,n(S,{get when(){return Ge(()=>!!V())()&&te()},children:F=>(()=>{var O=Ln(),re=O.firstChild,T=re.firstChild,R=T.firstChild,Ce=R.nextSibling,Qe=Ce.firstChild,Ke=Qe.nextSibling;Ke.nextSibling;var et=T.nextSibling,tt=et.firstChild,Ie=re.nextSibling,rt=Ie.firstChild,He=Ie.nextSibling,Ee=He.firstChild,E=Ee.firstChild,Be=E.nextSibling,Ye=Ee.nextSibling,We=Ye.firstChild,Ve=We.nextSibling,Se=Ve.firstChild;return e(R,()=>X.zap("w-3.5 h-3.5")),e(Ce,()=>l.hostname,Ke),e(et,()=>(F().percent||0).toFixed(1),tt),e(Be,()=>ol(F().speed)||"0 B/s"),e(Ve,()=>_t(F().uploaded),Se),e(Ve,()=>_t(F().total),null),_(yt=>Mt(rt,`height:100%;width:${F().percent||0}%;background:linear-gradient(90deg, #6366f1, #a855f7, #10b981);border-radius:999px;transition:width 0.2s;`,yt)),O})()}),null),ie.$$click=()=>l.onClose(),e(ie,()=>le()?"Close":"Cancel"),e(De,n(S,{get when(){return!le()},get children(){var F=Nn();return F.$$click=Q,e(F,()=>V()?"Uploading...":"Start Video Upload"),_(O=>{var re=V(),T=`padding:10px 22px;background:#4f46e5;border:none;border-radius:10px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;opacity:${V()?.6:1};`;return re!==O.e&&(F.disabled=O.e=re),O.t=Mt(F,T,O.t),O},{e:void 0,t:void 0}),F}}),null),_(F=>{var O=V(),re=V(),T=V();return O!==F.e&&(b.disabled=F.e=O),re!==F.t&&(he.disabled=F.t=re),T!==F.a&&(ie.disabled=F.a=T),F},{e:void 0,t:void 0,a:void 0}),_(()=>b.value=D()),_(()=>he.value=B()),u})()}gt(["click","input"]);var Hn=r('<div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2"><span>'),En=r('<div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Delete Extra Destination Files</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"><option value=after>Delete After (Safest — aborted on IO error)</option><option value=during>Delete During</option><option value=before>Delete Before (Free quota first)</option><option value=never>Never Delete'),Bn=r('<div class="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"><div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5 text-xs animate-scaleUp"><div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-800"><div class="flex items-center gap-3"><div class="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0"></div><div><h2 class="text-sm sm:text-base font-bold text-white flex items-center gap-2"><span>One-Time Cloud Folder Sync</span><span class="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-mono text-indigo-300">1-Time · Smart Sync</span></h2><p class="text-[11px] text-slate-400 mt-0.5">Source: <strong class=text-slate-200> (<!>)</strong> / <span class="font-mono text-indigo-300"></span></p></div></div><button type=button class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"></button></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5"><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Destination Account</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"></select></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Destination Parent Folder ID (Optional)</label><input type=text placeholder="Root folder (creates subfolder automatically)"class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono text-xs outline-none focus:border-indigo-500"></div></div><div class="grid grid-cols-3 gap-2"></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5"><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Compare Policy</label><select class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"><option value=size_mtime>Size &amp; ModTime (Default)</option><option value=size_only>Size Only (--size-only)</option><option value=ignore_existing>Skip Existing (--ignore-existing)</option><option value=update_newer>Skip Newer on Dest (--update)</option></select></div></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Transfers (1–16)</label><input type=number min=1 max=16 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Checkers (1–16)</label><input type=number min=1 max=16 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Max Retries</label><input type=number min=0 max=8 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Max Delete (0=∞)</label><input type=number min=0 class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Include Globs (comma separated)</label><input type=text placeholder="e.g. *.mp4, *.mkv (empty = all)"class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Exclude Globs (comma separated)</label><input type=text placeholder="*.tmp, *.part, .DS_Store"class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"></div></div><label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none"><input type=checkbox class=accent-indigo-500><span>Mirror empty subdirectories (--create-empty-src-dirs)</span></label><div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800"><div class="flex flex-wrap items-center gap-2"><button type=button class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"></button><button type=button class="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"title="Save as a recurring folder watcher in /tasks to auto-sync newly added files"></button></div><div class="flex items-center gap-2"><button type=button class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer">Cancel</button><button type=button class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md transition-all cursor-pointer disabled:opacity-50">'),Un=r("<option> (<!>)"),An=r('<button type=button><div class="font-bold text-xs"></div><div class="text-[10px] text-slate-400 mt-0.5 leading-snug">'),On=r('<div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1"><div class="font-bold text-[11px] flex items-center gap-1.5"><span> error(s) occurred while scanning folders:</span></div><ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">'),Vn=r('<div class="max-h-44 overflow-y-auto divide-y divide-slate-800/60 border border-slate-800 rounded-lg">'),Gn=r('<div class="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5 space-y-2.5"><div class="flex flex-wrap items-center justify-between gap-2"><span class="font-bold text-indigo-300">Dry-Run Sync Plan Preview</span><div class="flex flex-wrap items-center gap-2 text-[11px] font-mono"><span class=text-emerald-400>Copy: </span><span class=text-sky-400>Update: </span><span class=text-slate-400>Skip: </span><span class=text-rose-400>Delete: </span><span class=text-indigo-300>Transfer: '),Qn=r("<li>"),Kn=r('<div class="text-[11px] text-emerald-400">Destination is already in sync with source — 0 changes needed!'),Yn=r('<div class="text-[11px] text-rose-300 font-semibold">Dry-run could not complete cleanly due to errors above.'),Wn=r('<div class="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"><div class="flex items-center gap-2 min-w-0"><span></span><span class="font-mono text-slate-200 truncate"></span></div><span class="text-[10px] text-slate-500 shrink-0">');const qn={copy:"bg-emerald-500/15 text-emerald-300 border-emerald-500/30",update:"bg-sky-500/15 text-sky-300 border-sky-500/30",skip:"bg-slate-700/40 text-slate-400 border-slate-700",delete:"bg-rose-500/15 text-rose-300 border-rose-500/30",mkdir:"bg-indigo-500/15 text-indigo-300 border-indigo-500/30",rmdir:"bg-rose-500/15 text-rose-300 border-rose-500/30"};function Xn(l){const a=ge(()=>l.accounts.filter(T=>!(T.hostname===l.srcHostname&&(T.title||"")===(l.srcAccountTitle||"")))),y=()=>l.initialTargetAccount?l.initialTargetAccount.key:a()[0]?.key||l.accounts[0]?.key||"",[D,z]=k(y()),[B,oe]=k(""),[V,ke]=k("copy"),[te,K]=k("size_mtime"),[le,G]=k("after"),[c,I]=k(4),[h,s]=k(4),[Q,w]=k(0),[p,u]=k(3),[N,Y]=k(""),[f,M]=k("*.tmp, *.part, .DS_Store"),[g,U]=k(!1),[W,pe]=k(!1),[Z,ce]=k(!1),[H,ne]=k(!1),[me,b]=k(null),[fe,xe]=k(null),he=ge(()=>l.accounts.find(T=>T.key===D())||a()[0]||l.accounts[0]||null),De=T=>T.split(",").map(R=>R.trim()).filter(Boolean),ie=T=>{const R=he();return{mode:V(),compare_mode:te(),delete_mode:V()==="sync"?le():"never",max_delete:Math.max(0,Q()),transfers:Math.max(1,Math.min(16,c())),checkers:Math.max(1,Math.min(16,h())),max_retries:Math.max(0,Math.min(8,p())),dry_run:T,include_globs:De(N()),exclude_globs:De(f()),create_empty_dirs:g(),src_hostname:l.srcHostname,src_title:l.srcAccountTitle,src_folder_id:ze(l.srcFolder),src_folder_name:je(l.srcFolder),dst_hostname:R?.hostname||"",dst_title:R?.title||"",dst_folder_id:B().trim()}},F=async()=>{if(!he()){b("Select a destination cloud account first.");return}pe(!0),b(null),xe(null);try{const R=await L.request("host/copyfolder",ie(!0),95e3);R?.status==="ok"&&R.summary?xe(R.summary):b(R?.message||"Dry-run preview failed")}catch(R){b(R?.message||"Dry-run preview failed")}finally{pe(!1)}},O=async()=>{const T=he();if(!T){b("Select a destination cloud account first.");return}ce(!0),b(null);try{const R=await L.request("host/copyfolder",ie(!1));R?.status==="ok"?(l.onStarted(R.task_id||"",`${V().toUpperCase()} "${je(l.srcFolder)}" (${l.srcHostname} → ${T.serviceName||T.hostname})`),l.onClose()):b(R?.message||"Failed to start folder sync")}catch(R){b(R?.message||"Failed to start folder sync")}finally{ce(!1)}},re=async()=>{const T=he();if(!T){b("Select a destination cloud account first.");return}ne(!0),b(null);try{const R=je(l.srcFolder),Ce=await L.request("tasks/create",{...ie(!1),name:`Watch ${R} (${l.srcHostname} → ${T.hostname})`,enabled:!0,run_mode:"watch",interval_minutes:15,run_immediately:!1});if(Ce?.status==="ok"){const Qe=`Saved "${R}" to Task Runner (/tasks)`;l.onSaved&&l.onSaved(Qe),l.onClose()}else b(Ce?.message||"Failed to save to Task Runner")}catch(R){b(R?.message||"Failed to save to Task Runner")}finally{ne(!1)}};return(()=>{var T=Bn(),R=T.firstChild,Ce=R.firstChild,Qe=Ce.firstChild,Ke=Qe.firstChild,et=Ke.nextSibling,tt=et.firstChild,Ie=tt.nextSibling,rt=Ie.firstChild,He=rt.nextSibling,Ee=He.firstChild,E=Ee.nextSibling;E.nextSibling;var Be=He.nextSibling,Ye=Be.nextSibling,We=Qe.nextSibling,Ve=Ce.nextSibling,Se=Ve.firstChild,yt=Se.firstChild,wt=yt.nextSibling,qt=Se.nextSibling,Xt=qt.firstChild,Rt=Xt.nextSibling,kt=Ve.nextSibling,bt=kt.nextSibling,Ct=bt.firstChild,mt=Ct.firstChild,qe=mt.nextSibling,Ze=bt.nextSibling,St=Ze.firstChild,Ht=St.firstChild,Tt=Ht.nextSibling,xt=St.nextSibling,Jt=xt.firstChild,It=Jt.nextSibling,Nt=xt.nextSibling,Zt=Nt.firstChild,Et=Zt.nextSibling,Bt=Nt.nextSibling,Ut=Bt.firstChild,At=Ut.nextSibling,Ot=Ze.nextSibling,Pt=Ot.firstChild,el=Pt.firstChild,Vt=el.nextSibling,tl=Pt.nextSibling,ll=tl.firstChild,Gt=ll.nextSibling,t=Ot.nextSibling,o=t.firstChild,x=t.nextSibling,v=x.firstChild,$=v.firstChild,A=$.nextSibling,se=v.nextSibling,d=se.firstChild,ve=d.nextSibling;return T.$$click=i=>{i.target===i.currentTarget&&l.onClose()},e(Ke,()=>X.refresh("w-5 h-5")),e(He,()=>l.srcHostname,Ee),e(He,()=>l.srcAccountTitle||"default",E),e(Ye,()=>je(l.srcFolder)),We.$$click=()=>l.onClose(),e(We,()=>X.close("w-4 h-4")),e(R,n(S,{get when(){return me()},get children(){var i=Hn(),P=i.firstChild;return e(i,()=>X.alertTriangle("w-4 h-4 shrink-0"),P),e(P,me),i}}),Ve),wt.addEventListener("change",i=>{z(i.currentTarget.value),xe(null)}),e(wt,n(Le,{get each(){return l.accounts},children:i=>(()=>{var P=Un(),de=P.firstChild,$e=de.nextSibling;return $e.nextSibling,e(P,()=>i.title||i.label,de),e(P,()=>i.serviceName,$e),_(()=>P.selected=i.key===D()),_(()=>P.value=i.key),P})()})),Rt.$$input=i=>{oe(i.currentTarget.value),xe(null)},e(kt,()=>[{id:"copy",label:"Copy",desc:"Copy new/changed only (no delete)"},{id:"sync",label:"Sync (Mirror)",desc:"Mirror exact tree (safe delete-after)"},{id:"move",label:"Move",desc:"Copy then delete verified source"}].map(i=>(()=>{var P=An(),de=P.firstChild,$e=de.nextSibling;return P.$$click=()=>{ke(i.id),xe(null)},e(de,()=>i.label),e($e,()=>i.desc),_(()=>_e(P,`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${V()===i.id?"bg-indigo-600/20 border-indigo-500 text-white shadow-sm":"bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"}`)),P})())),qe.addEventListener("change",i=>{K(i.currentTarget.value),xe(null)}),e(bt,n(S,{get when(){return V()==="sync"},get children(){var i=En(),P=i.firstChild,de=P.nextSibling;return de.addEventListener("change",$e=>{G($e.currentTarget.value),xe(null)}),_(()=>de.value=le()),i}}),null),Tt.$$input=i=>I(Number(i.currentTarget.value)||4),It.$$input=i=>s(Number(i.currentTarget.value)||4),Et.$$input=i=>{const P=parseInt(i.currentTarget.value,10);u(Number.isNaN(P)?3:Math.max(0,Math.min(8,P)))},At.$$input=i=>w(Math.max(0,Number(i.currentTarget.value)||0)),Vt.$$input=i=>Y(i.currentTarget.value),Gt.$$input=i=>M(i.currentTarget.value),o.addEventListener("change",i=>U(i.currentTarget.checked)),e(R,n(S,{get when(){return fe()},children:i=>(()=>{var P=Gn(),de=P.firstChild,$e=de.firstChild,Xe=$e.nextSibling,be=Xe.firstChild;be.firstChild;var Ne=be.nextSibling;Ne.firstChild;var Ue=Ne.nextSibling;Ue.firstChild;var ue=Ue.nextSibling;ue.firstChild;var Te=ue.nextSibling;return Te.firstChild,e(be,()=>i().to_copy_count,null),e(Ne,()=>i().to_update_count,null),e(Ue,()=>i().skipped_files,null),e(ue,()=>i().to_delete_count,null),e(Te,()=>_t(i().total_bytes),null),e(P,n(S,{get when(){return(i().errors||[]).length>0},get children(){var ot=On(),Me=ot.firstChild,it=Me.firstChild,ht=it.firstChild,lt=Me.nextSibling;return e(Me,()=>X.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400"),it),e(it,()=>(i().errors||[]).length,ht),e(lt,n(Le,{get each(){return i().errors||[]},children:vt=>(()=>{var st=Qn();return e(st,vt),st})()})),ot}}),null),e(P,n(S,{get when(){return(i().planned_actions||[]).length>0},get fallback(){return n(S,{get when(){return(i().errors||[]).length===0},get fallback(){return Yn()},get children(){return Kn()}})},get children(){var ot=Vn();return e(ot,n(Le,{get each(){return i().planned_actions||[]},children:Me=>(()=>{var it=Wn(),ht=it.firstChild,lt=ht.firstChild,vt=lt.nextSibling,st=ht.nextSibling;return e(lt,()=>Me.action),e(vt,()=>Me.rel_path),e(st,(()=>{var nt=Ge(()=>!!Me.size);return()=>nt()?_t(Me.size):Me.reason||""})()),_(nt=>{var Ft=`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase shrink-0 ${qn[Me.action]||"bg-slate-800 text-slate-300 border-slate-700"}`,Qt=Me.rel_path;return Ft!==nt.e&&_e(lt,nt.e=Ft),Qt!==nt.t&&Re(vt,"title",nt.t=Qt),nt},{e:void 0,t:void 0}),it})()})),ot}}),null),P})()}),x),$.$$click=()=>void F(),e($,()=>W()?"Scanning Trees...":"Dry-Run Preview"),A.$$click=()=>void re(),e(A,()=>H()?"Saving...":"+ Save to Task Runner"),d.$$click=()=>l.onClose(),ve.$$click=()=>void O(),e(ve,(()=>{var i=Ge(()=>!!Z());return()=>i()?"Starting...":`Run 1-Time ${V().toUpperCase()} (${c()}x)`})()),_(i=>{var P=W()||Z()||H(),de=W()||Z()||H(),$e=Z()||W()||H();return P!==i.e&&($.disabled=i.e=P),de!==i.t&&(A.disabled=i.t=de),$e!==i.a&&(ve.disabled=i.a=$e),i},{e:void 0,t:void 0,a:void 0}),_(()=>wt.value=D()),_(()=>Rt.value=B()),_(()=>qe.value=te()),_(()=>Tt.value=c()),_(()=>It.value=h()),_(()=>Et.value=p()),_(()=>At.value=Q()),_(()=>Vt.value=N()),_(()=>Gt.value=f()),_(()=>o.checked=g()),T})()}gt(["click","input"]);var Jn=r('<button class="fm-tool-btn fm-tool-btn-back">← Back to Accounts'),Zn=r("<div class=fm-account-pill><span class=fm-account-dot></span><span class=fm-account-pill-label>Account:</span><strong class=fm-account-pill-title>"),er=r('<div style="margin:8px 16px 0;padding:8px 14px;background:rgba(15,23,42,0.85);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px"><span style=color:#c7d2fe;font-weight:700> selected</span><div style=display:flex;align-items:center;gap:8px><button type=button class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"><span></span></button><button type=button class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50">Clear'),tr=r('<div class=fm-error-bar><span class="inline-flex mr-1.5 text-rose-400"></span><span></span><button class=fm-error-retry>Retry'),lr=r("<strong>–"),nr=r("<strong>"),rr=r("<span class=fm-page-breakdown>(<!> <!>, <!> <!>)"),or=r('<button type=button class="fm-page-btn fm-page-btn-active"title="Fetch next page from remote provider">'),ir=r('<div class=fm-pagination><div class=fm-page-summary></div><div class=fm-page-controls><button type=button class=fm-page-btn title="First page">«</button><button type=button class=fm-page-btn title="Previous page">‹ Prev</button><button type=button class=fm-page-btn title="Next page">Next ›</button><button type=button class=fm-page-btn title="Last page">»</button></div><div class=fm-page-size-wrap><span class=fm-page-info>Per page:</span><select class=fm-page-size-select>'),sr=r("<div class=pr-cm-toast>"),ar=r('<div class=fm-root><div class=fm-toolbar><div class=fm-toolbar-left><button class="fm-tool-btn fm-tool-btn-primary inline-flex items-center gap-1.5"><span>Upload</span></button><button class="fm-tool-btn inline-flex items-center gap-1.5"><span>Create Folder</span></button><button class=fm-tool-btn> Reload</button></div></div><div class=fm-nav-bar><div class=fm-breadcrumbs></div><div class=fm-search-wrap><input class=fm-search type=text placeholder="Input search text"></div></div><div class=fm-table-wrap><table class=fm-table><thead><tr><th class="fm-th fm-th-check"><input type=checkbox class=fm-checkbox title="Select all items on this page"></th><th class="fm-th fm-th-name"><button type=button class=fm-sort-btn>Name </button></th><th class="fm-th fm-th-filter"aria-label=Actions></th><th class=fm-th><button type=button class=fm-sort-btn>Views </button></th><th class=fm-th><button type=button class=fm-sort-btn>Created At </button></th><th class=fm-th><button type=button class=fm-sort-btn>Size </button></th></tr></thead><tbody>'),dr=r('<button class="fm-tool-btn inline-flex items-center gap-1.5"style=background:rgba(79,70,229,0.2);border-color:rgba(99,102,241,0.5);color:#c7d2fe><span>Paste "<!>" (<!>)'),cr=r('<button class="fm-tool-btn inline-flex items-center"title="Clear clipboard"style="padding:5px 8px;color:#94a3b8">'),pr=r('<div style="margin:8px 16px 0;padding:10px 14px;background:rgba(79,70,229,0.14);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;flex-direction:column;gap:6px"><div style=display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:#e0e7ff><span class="inline-flex items-center gap-1.5"> <span></span></span><div class="flex items-center gap-2 shrink-0"><span>%</span></div></div><div style=height:5px;background:#1e293b;border-radius:999px;overflow:hidden><div>'),fr=r('<button type=button class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer">Cancel'),ur=r("<span class=fm-crumb-sep>"),gr=r("<span class=fm-crumb-wrap><button>"),br=r('<tr><td colspan=6 class=fm-empty-cell><div class=fm-empty><div class="fm-empty-icon flex justify-center text-slate-600 mb-2"></div><p class=fm-empty-title></p><p class=fm-empty-sub>'),mr=r('<tr><td class="fm-td fm-td-check"><input type=checkbox class=fm-checkbox></td><td class="fm-td fm-td-name"><button class=fm-folder-btn><span class=fm-folder-icon></span><span></span></button></td><td class="fm-td fm-td-action"style=position:relative><button class=fm-action-dots title="Right-click or click for actions">···</button></td><td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—</td><td class="fm-td fm-dash">—'),xr=r('<tr><td class="fm-td fm-td-check"><input type=checkbox class=fm-checkbox></td><td class="fm-td fm-td-name"><span class=fm-file-icon></span><span class=fm-file-name style=cursor:pointer></span></td><td class="fm-td fm-td-action"style=position:relative><button class=fm-action-dots title="Right-click or click for actions">···</button></td><td class="fm-td fm-meta"></td><td class="fm-td fm-meta"></td><td class="fm-td fm-meta">'),hr=r("<span>0 matching items on loaded pages"),vr=r("<button type=button>"),$r=r("<span class=fm-page-ellipsis>"),_r=r("<option>");function yr(){try{const l=parseInt(localStorage.getItem("up_cloud_page_size")||"25",10);if([10,25,50,100,200].includes(l))return l}catch{}return 25}function wr(l,a){if(a<=7)return Array.from({length:a},(B,oe)=>oe+1);const y=[1],D=Math.max(2,l-1),z=Math.min(a-1,l+1);D>2&&y.push("…");for(let B=D;B<=z;B++)y.push(B);return z<a-1&&y.push("…"),y.push(a),y}function kr(l){const a=()=>l.hostname||"doodstream",y=()=>l.accountTitle||"",D=()=>l.accounts||[],z=()=>l.clipboardItem??null,B=t=>{l.setClipboardItem&&l.setClipboardItem(t)},[oe,V]=k([{id:"",name:"Home"}]),[ke,te]=k([]),[K,le]=k([]),[G,c]=k(1),[I,h]=k(yr()),[s,Q]=k("name"),[w,p]=k("asc"),[u,N]=k(!1),[Y,f]=k(!1),[M,g]=k(""),[U,W]=k(!1),[pe,Z]=k(null),[ce,H]=k(""),[ne,me]=k(new Set),[b,fe]=k(null),[xe,he]=k(null),[De,ie]=k(null),[F,O]=k(null),[re,T]=k(null),[R,Ce]=k(!1),[Qe,Ke]=k(null),[et,tt]=k(null),[Ie,rt]=k(!1);let He=0,Ee=null;const E=t=>{O(t),Ee&&clearTimeout(Ee),Ee=setTimeout(()=>O(null),2600)};Dt(()=>{Ee&&clearTimeout(Ee)});const Be=ge(()=>{const t=oe(),o=t[t.length-1];return o?.id!==void 0&&o?.id!==null?String(o.id):""}),Ye=ge(()=>{const t=oe(),o=t[t.length-1];return o?.name&&o.name!=="Home"?o.name:"Root"}),We=(t,o=!1,x="")=>{const v=++He,$=(x||"").trim(),A=!!$;A?f(!0):(N(!0),f(!1),g(""),W(!1),me(new Set)),Z(null);const se=t!=null?String(t):"",d=a(),ve=y();L.request(`host/${d}-files`,{title:ve,fld_id:se,folder_id:se,page_token:$,no_cache:o},3e4).then(i=>{if(v!==He)return;if(N(!1),f(!1),!i||i.status==="error"){Z(i?.message||"Failed to load folder");return}let P=[],de=[];if(Array.isArray(i.list))for(const be of i.list)be?.type==="folder"?P.push(be):de.push(be);else{const be=i.data?.result||i.data||{};P=Array.isArray(be.folders)?be.folders:[],de=Array.isArray(be.files)?be.files:[]}const $e=i.pagination||i.data?.pagination||{},Xe=typeof $e.next_token=="string"?$e.next_token.trim():"";g(Xe),W(!!($e.has_more&&Xe)),A?(te(be=>{const Ne=new Set(be.map(ue=>ze(ue)||ue.name||"")),Ue=[...be];for(const ue of P){const Te=ze(ue)||ue.name||"";(!Te||!Ne.has(Te))&&(Te&&Ne.add(Te),Ue.push(ue))}return Ue}),le(be=>{const Ne=new Set(be.map(ue=>ze(ue)||ue.name||ue.title||"")),Ue=[...be];for(const ue of de){const Te=ze(ue)||ue.name||ue.title||"";(!Te||!Ne.has(Te))&&(Te&&Ne.add(Te),Ue.push(ue))}return Ue})):(te(P),le(de))}).catch(i=>{v===He&&(N(!1),f(!1),Z(i?.message||"Failed to load folder"))})},Ve=()=>{const t=M();!t||Y()||u()||We(Be(),!1,t)},Se=()=>We(Be(),!0);let yt=`${a()}:${y()}`;ut(()=>{const t=`${a()}:${y()}`;t!==yt&&(yt=t,V([{id:"",name:"Home"}]),H(""),c(1))}),il(()=>{const t=()=>fe(null);window.addEventListener("click",t),window.addEventListener("scroll",t,!0),Dt(()=>{window.removeEventListener("click",t),window.removeEventListener("scroll",t,!0)})}),ut(()=>{const t=a();y();const o=d=>{d.status==="error"?(zt({title:"Create Folder Failed",message:d.message,variant:"error"}),N(!1)):Se()};L.on(`host/${t}-createfolder`,o);const x=d=>{Ie()||(d.status==="error"?(zt({title:"Delete Failed",message:d.message,variant:"error"}),N(!1)):Se())};L.on(`host/${t}-deletefile`,x),L.on(`host/${t}-deletefolder`,x);const v=d=>{const ve=Number(d?.percent||0).toFixed(1),i=d?.speed!==void 0&&d?.speed!==null?Number(d.speed):d?.speed_mbps?Number(d.speed_mbps)*1024*1024:0,P=ol(i),de=P?` (${P})`:"";T({text:`${d?.mode==="cut"?"Moving":"Copying"} "${d?.file_name||"file"}" (${d?.src_hostname} → ${d?.dst_hostname}) — ${ve}%${de}`,pct:Number(d?.percent||0)})},$=d=>{if(T(null),d?.status==="error")Z(d.message||"Cross-host copy failed"),E(`Copy failed: ${d.message||"Unknown error"}`);else if(d?.status==="cancelled")E(d?.message||"Transfer canceled");else{if((d?.mode==="cut"||d?.mode==="move")&&!d?.warning){const ve=z();ve&&ve.mode==="cut"&&B(null)}E(d?.message||"File copied successfully"),Se()}},A=d=>{d?.task_id&&tt(String(d.task_id));const ve=Number(d?.percent||0).toFixed(1),i=Number(d?.completed_files||0)+Number(d?.updated_files||0),P=Number(d?.skipped_files||0),de=Number(d?.deleted_files||0),$e=Number(d?.total_files||0),Xe=d?.phase?`[${String(d.phase).toUpperCase()}] `:"",be=Array.isArray(d?.active_transfers)?d.active_transfers.length:0,Ne=be>1?` — ${be} active transfers`:d?.current_file?` — ${d.current_file}`:"",Ue=P>0?`, ${P} skipped`:"",ue=de>0?`, ${de} deleted`:"",Te=d?.speed_bps>0?` (${ol(d.speed_bps)})`:"";T({text:`${Xe}"${d?.folder_name||"folder"}" (${i}/${$e}${Ue}${ue}) ${ve}%${Te}${Ne}`,pct:Number(d?.percent||0)})},se=d=>{d?.started||d?.dry_run||(T(null),tt(null),d?.status==="error"?(Z(d.message||"Folder sync failed"),E(`Folder sync failed: ${d.message||"Unknown error"}`)):(E(d?.message||"Folder synced successfully"),Se()))};L.on("host/copy-progress",v),L.on("host/copyfile",$),L.on("host/copyfolder-progress",A),L.on("host/copyfolder",se),Dt(()=>{L.off(`host/${t}-createfolder`,o),L.off(`host/${t}-deletefile`,x),L.off(`host/${t}-deletefolder`,x),L.off("host/copy-progress",v),L.off("host/copyfile",$),L.off("host/copyfolder-progress",A),L.off("host/copyfolder",se)})}),ut(()=>{const t=Be();a(),y(),We(t)});const wt=t=>{const o=t.fld_id!==void 0&&t.fld_id!==null&&t.fld_id!==""?t.fld_id:t.id!==void 0&&t.id!==null?t.id:"",x=String(o);V(v=>[...v,{id:x,name:t.name||"Folder"}]),H(""),c(1)},qt=t=>{V(o=>o.slice(0,t+1)),H(""),c(1)},Xt=async()=>{const t=await kl({title:"Create New Folder",message:"Enter a name for the new remote folder:",placeholder:"New folder name...",confirmText:"Create Folder"});t&&(N(!0),L.send(`host/${a()}-createfolder`,{title:y(),parent_id:Be(),name:t}))},Rt=async t=>{const o=t.name||t.title||t.file_code;if(await nl({title:t._type==="folder"?"Delete Remote Folder":"Delete Remote File",message:`Are you sure you want to permanently delete "${o}"?`,confirmText:"Delete",variant:"danger"}))if(N(!0),t._type==="folder"){const v=t.fld_id!==void 0&&t.fld_id!==null?String(t.fld_id):String(t.id||t.code||"");L.send(`host/${a()}-deletefolder`,{title:y(),folder_id:v,fld_id:v})}else{const v=t.file_code||t.filecode||t.code||t.id;L.send(`host/${a()}-deletefile`,{title:y(),file_id:String(v)})}},kt=ge(()=>{const t=ce().trim().toLowerCase(),o=w()==="asc"?1:-1,x=ke().filter(v=>!t||(v.name||"").toLowerCase().includes(t)).map((v,$)=>({...v,_type:"folder",_key:"f_"+(v.fld_id??v.id??v.code??$)}));return x.sort((v,$)=>(v.name||"").localeCompare($.name||"")*o),x}),bt=ge(()=>{const t=ce().trim().toLowerCase(),o=s(),x=w()==="asc"?1:-1,v=K().filter($=>!t||($.title||$.name||$.file_code||$.filecode||"").toLowerCase().includes(t)).map(($,A)=>({...$,_type:"file",_key:"fi_"+($.file_code||$.filecode||$.code||$.id||A)}));return v.sort(($,A)=>{if(o==="views")return(parseInt(String($.views||0),10)-parseInt(String(A.views||0),10))*x;if(o==="size")return(parseInt(String($.size||0),10)-parseInt(String(A.size||0),10))*x;if(o==="uploaded")return String($.uploaded??$.created_at??"").localeCompare(String(A.uploaded??A.created_at??""))*x;const se=$.title||$.name||$.file_code||"",d=A.title||A.name||A.file_code||"";return se.localeCompare(d)*x}),v}),Ct=ge(()=>[...kt(),...bt()]),mt=ge(()=>Ct().length),qe=ge(()=>Math.max(1,Math.ceil(mt()/I()))),Ze=ge(()=>Math.min(Math.max(1,G()),qe())),St=ge(()=>(Ze()-1)*I()),Ht=ge(()=>Math.min(St()+I(),mt())),Tt=ge(()=>Ct().slice(St(),Ht()));ut(()=>{G()>qe()&&c(qe())});const xt=t=>{s()===t?p(o=>o==="asc"?"desc":"asc"):(Q(t),p(t==="name"?"asc":"desc")),c(1)},Jt=t=>{h(t),c(1);try{localStorage.setItem("up_cloud_page_size",String(t))}catch{}},It=t=>{me(o=>{const x=new Set(o);return x.has(t)?x.delete(t):x.add(t),x})},Nt=ge(()=>{const t=Tt(),o=ne();return t.length>0&&t.every(x=>o.has(x._key||""))}),Zt=()=>{const t=Tt(),o=Nt();me(x=>{const v=new Set(x);return o?t.forEach($=>v.delete($._key||"")):t.forEach($=>v.add($._key||"")),v})},Et=async()=>{const t=ne();if(t.size===0||Ie())return;const o=Ct().filter(se=>t.has(se._key||""));if(o.length===0||!await nl({title:`Delete ${o.length} Selected Item(s)`,message:`Are you sure you want to permanently delete ${o.length} selected item(s) from ${a()}?`,confirmText:`Delete (${o.length})`,variant:"danger"}))return;rt(!0);let v=0,$=0,A="";try{for(const se of o){const d=se._type==="folder"?`host/${a()}-deletefolder`:`host/${a()}-deletefile`,ve=ze(se),i=se._type==="folder"?{title:y(),folder_id:ve,fld_id:ve}:{title:y(),file_id:ve},P=await L.request(d,i,2e4);P?.status==="ok"?v++:($++,A||(A=P?.message||"Delete failed"))}}finally{rt(!1)}me(new Set),Se(),$>0?E(`Deleted ${v} item(s), ${$} failed${A?` (${A})`:""}`):E(`Deleted ${v} selected item(s)`)},Bt=(t,o)=>{t.preventDefault(),t.stopPropagation(),fe({item:o,x:t.clientX,y:t.clientY})},Ut=(t,o)=>{t.preventDefault(),t.stopPropagation();const x=t.currentTarget.getBoundingClientRect();fe({item:o,x:x.left-180,y:x.bottom+6})},At=t=>{const o=ze(t),x=je(t),v=dt(a(),t);B({mode:"cut",srcHostname:a(),srcAccountTitle:y(),srcFolderName:Ye(),fileId:o,fileName:x,downloadUrl:v,item:t}),navigator.clipboard?.writeText(o),E(`Cut "${x}" — switch folder or host account and click Paste`)},Ot=t=>{const o=ze(t),x=je(t),v=dt(a(),t),$=t._type==="folder";B({mode:"copy",srcHostname:a(),srcAccountTitle:y(),srcFolderName:Ye(),isFolder:$,fileId:o,fileName:x,downloadUrl:v,item:t}),navigator.clipboard?.writeText(v||x),E($?`Copied folder "${x}" — switch to target host/folder and click Paste to sync`:`Copied "${x}" — switch folder or host account and click Paste`)},Pt=t=>{const o=z();if(!o)return;const x=!!(t&&t._type==="folder"),v=x?ze(t):Be(),$=x?je(t):Ye(),A=o.fileName||je(o.item),se=o.srcHostname||a(),d=se==="local",ve=d?"Local File":se;if(o.isFolder&&!d){T({text:`Copying folder "${A}" (${ve} → ${y()||a()})...`,pct:5}),L.send("host/copyfolder",{mode:"copy",compare_mode:"size_mtime",delete_mode:"never",skip_existing:!0,src_hostname:se,src_title:o.srcAccountTitle??y(),src_folder_id:o.fileId||ze(o.item),src_folder_name:A,dst_hostname:a(),dst_title:y(),dst_folder_id:v||"",dst_folder_name:$||"Root"});return}T({text:`${o.mode==="cut"?"Moving":"Copying"} "${A}" (${ve} → ${y()||a()})...`,pct:5}),L.send("host/copyfile",{mode:o.mode||"copy",src_hostname:se,src_title:o.srcAccountTitle??(d?"Local Disk":y()),src_folder_name:o.srcFolderName||"",file_id:o.fileId||ze(o.item),file_name:A,download_url:o.downloadUrl||(d?"":dt(se,o.item)),dst_hostname:a(),dst_title:y(),dst_folder_id:v||"",dst_folder_name:$||"Root"})},el=(t,o)=>{if(!t||!o)return;const x=ze(t),v=je(t);if(t._type==="folder"){T({text:`Copying folder "${v}" (${a()} → ${o.serviceName||o.hostname})...`,pct:5}),L.send("host/copyfolder",{mode:"copy",compare_mode:"size_mtime",delete_mode:"never",skip_existing:!0,src_hostname:a(),src_title:y(),src_folder_id:x,src_folder_name:v,dst_hostname:o.hostname,dst_title:o.title||"",dst_folder_id:"",dst_folder_name:"Root"});return}const $=dt(a(),t);T({text:`Copying "${v}" (${a()} → ${o.serviceName||o.hostname})...`,pct:5}),L.send("host/copyfile",{mode:"copy",src_hostname:a(),src_title:y(),src_folder_name:Ye(),file_id:x,file_name:v,download_url:$,dst_hostname:o.hostname,dst_title:o.title||"",dst_folder_id:"",dst_folder_name:"Root"})},Vt=async t=>{if(!t||t._type==="folder")return;const o=ze(t),x=je(t),v=dt(a(),t);E(`Sending "${x}" to Download Manager...`);try{const $=await L.request("host/download-to-local",{hostname:a(),title:y(),file_id:o,file_name:x,download_url:v},45e3);if($?.status==="ok")E($.message||`Queued "${x}" in Download Manager`);else if($?.status==="exists"){if(await nl({title:"File Already Exists",message:`"${x}" already exists in your Downloads folder. Re-download and overwrite it?`,confirmText:"Overwrite & Download",variant:"warning"})){const se=await L.request("host/download-to-local",{hostname:a(),title:y(),file_id:o,file_name:x,download_url:v,force:!0},45e3);se?.status==="ok"?E(se.message||`Queued "${x}" in Download Manager`):zt({title:"Download Failed",message:se?.message||"Failed to enqueue download",variant:"error"})}}else{const A=$?.message||"Failed to start download";zt({title:/not supported/i.test(A)?"Cloud Download Not Supported":"Cloud Download Failed",message:A,variant:"error"})}}catch($){zt({title:"Download Failed",message:$?.message||"Failed to send file to Download Manager",variant:"error"})}},tl=(t,o)=>{const x=dt(a(),o),v=/^https?:\/\//i.test(x),$=ze(o);if(t==="link"){if(!v){E("No shareable link available for this item");return}navigator.clipboard?.writeText(x),E("Share link copied to clipboard")}else if(t==="embed"){if(!v){E("No embed URL available for this item");return}const A=`<iframe src="${x}" width="640" height="360" frameborder="0" allowfullscreen></iframe>`;navigator.clipboard?.writeText(A),E("Embed HTML copied to clipboard")}else t==="id"?(navigator.clipboard?.writeText($),E(`Copied ID: ${$}`)):t==="open"&&(v?window.open(x,"_blank","noopener,noreferrer"):ie(o))},ll=t=>{t._type==="folder"?wt(t):ie(t)},Gt=ge(()=>wr(Ze(),qe()));return(()=>{var t=ar(),o=t.firstChild,x=o.firstChild,v=x.firstChild,$=v.firstChild,A=v.nextSibling,se=A.firstChild,d=A.nextSibling,ve=d.firstChild,i=o.nextSibling,P=i.firstChild,de=P.nextSibling,$e=de.firstChild,Xe=i.nextSibling,be=Xe.firstChild,Ne=be.firstChild,Ue=Ne.firstChild,ue=Ue.firstChild,Te=ue.firstChild,ot=ue.nextSibling,Me=ot.firstChild;Me.firstChild;var it=ot.nextSibling,ht=it.nextSibling,lt=ht.firstChild;lt.firstChild;var vt=ht.nextSibling,st=vt.firstChild;st.firstChild;var nt=vt.nextSibling,Ft=nt.firstChild;Ft.firstChild;var Qt=Ne.nextSibling;return e(x,n(S,{get when(){return l.onBack},get children(){var m=Jn();return m.$$click=()=>l.onBack?.(),m}}),v),v.$$click=()=>Ce(!0),e(v,()=>X.cloudUpload("w-3.5 h-3.5"),$),A.$$click=()=>void Xt(),e(A,()=>X.folder("w-3.5 h-3.5"),se),d.$$click=Se,e(d,n(en,{}),ve),e(x,n(S,{get when(){return z()},children:m=>[(()=>{var j=dr(),J=j.firstChild,ee=J.firstChild,q=ee.nextSibling,ye=q.nextSibling,Fe=ye.nextSibling;return Fe.nextSibling,j.$$click=()=>Pt(null),e(j,()=>X.copy("w-3.5 h-3.5"),J),e(J,()=>m().fileName,q),e(J,(()=>{var we=Ge(()=>m().srcHostname==="local");return()=>we()?"Local File":m().srcHostname})(),Fe),_(()=>Re(j,"title",`Paste "${m().fileName}" from ${m().srcHostname==="local"?"Local File":m().srcHostname} into this folder`)),j})(),(()=>{var j=cr();return j.$$click=()=>B(null),e(j,()=>X.close("w-3 h-3")),j})()]}),null),e(o,n(S,{get when(){return y()},get children(){var m=Zn(),j=m.firstChild,J=j.nextSibling,ee=J.nextSibling;return e(ee,y),m}}),null),e(t,n(S,{get when(){return re()},children:m=>(()=>{var j=pr(),J=j.firstChild,ee=J.firstChild,q=ee.firstChild,ye=q.nextSibling,Fe=ee.nextSibling,we=Fe.firstChild,Ae=we.firstChild,Pe=J.nextSibling,C=Pe.firstChild;return e(ee,()=>X.refresh("w-3.5 h-3.5 animate-spin"),q),e(ye,()=>m().text),e(we,()=>Math.round(m().pct||0),Ae),e(Fe,n(S,{get when(){return et()},children:ae=>(()=>{var Oe=fr();return Oe.$$click=()=>{L.send("host/copyfolder-cancel",{task_id:ae()}),E("Canceling folder sync...")},Oe})()}),null),_(ae=>Mt(C,`height:100%;width:${Math.max(4,Math.min(100,m().pct||5))}%;background:linear-gradient(90deg,#6366f1,#38bdf8);transition:width 0.25s ease;`,ae)),j})()}),i),e(P,n(Le,{get each(){return oe()},children:(m,j)=>(()=>{var J=gr(),ee=J.firstChild;return e(J,n(S,{get when(){return j()>0},get children(){var q=ur();return e(q,n(hl,{})),q}}),ee),ee.$$click=()=>qt(j()),e(ee,n(S,{get when(){return j()===0},get children(){return n(ln,{})}}),null),e(ee,()=>m.name,null),_(()=>_e(ee,`fm-crumb ${j()===oe().length-1?"fm-crumb-active":""}`)),J})()})),e(de,n(tn,{}),$e),$e.$$input=m=>{H(m.currentTarget.value),c(1)},e(t,n(S,{get when(){return ne().size>0},get children(){var m=er(),j=m.firstChild,J=j.firstChild,ee=j.nextSibling,q=ee.firstChild,ye=q.firstChild,Fe=q.nextSibling;return e(j,()=>ne().size,J),q.$$click=()=>void Et(),e(q,()=>X.trash("w-3.5 h-3.5"),ye),e(ye,()=>Ie()?"Deleting...":"Delete Selected"),Fe.$$click=()=>me(new Set),_(we=>{var Ae=Ie(),Pe=Ie();return Ae!==we.e&&(q.disabled=we.e=Ae),Pe!==we.t&&(Fe.disabled=we.t=Pe),we},{e:void 0,t:void 0}),m}}),Xe),e(t,n(S,{get when(){return pe()},get children(){var m=tr(),j=m.firstChild,J=j.nextSibling,ee=J.nextSibling;return e(j,()=>X.alertTriangle("w-4 h-4")),e(J,pe),ee.$$click=Se,m}}),Xe),Te.addEventListener("change",Zt),Me.$$click=()=>xt("name"),e(Me,n(Kt,{}),null),lt.$$click=()=>xt("views"),e(lt,n(Kt,{}),null),st.$$click=()=>xt("uploaded"),e(st,n(Kt,{}),null),Ft.$$click=()=>xt("size"),e(Ft,n(Kt,{}),null),e(Qt,n(S,{get when(){return!u()},get fallback(){return n(Le,{each:[1,2,3,4,5,6,7],children:()=>n(cn,{})})},get children(){return n(S,{get when(){return Ct().length>0||pe()},get fallback(){return(()=>{var m=br(),j=m.firstChild,J=j.firstChild,ee=J.firstChild,q=ee.nextSibling,ye=q.nextSibling;return e(ee,()=>X.folderOpen("w-8 h-8")),e(q,()=>ce().trim()?"No items match your search":"This folder is empty"),e(ye,()=>ce().trim()?"Try a different search term or clear the filter":"No files or folders found here"),m})()},get children(){return n(Le,{get each(){return Tt()},children:m=>{const j=m._key||"",J=()=>b()?.item?._key===j,ee=()=>ne().has(j);return n(S,{get when(){return m._type==="folder"},get fallback(){return(()=>{var q=xr(),ye=q.firstChild,Fe=ye.firstChild,we=ye.nextSibling,Ae=we.firstChild,Pe=Ae.nextSibling,C=we.nextSibling,ae=C.firstChild,Oe=C.nextSibling,Je=Oe.nextSibling,$t=Je.nextSibling;return q.$$contextmenu=at=>Bt(at,m),Fe.addEventListener("change",()=>It(j)),e(Ae,n(Zl,{})),Pe.$$click=()=>ie(m),e(Pe,()=>m.title||m.name||m.file_code),ae.$$click=at=>Ut(at,m),e(Oe,()=>parseInt(String(m.views||0),10).toLocaleString()),e(Je,()=>Fl(m.uploaded??m.created_at)),e($t,()=>{const at=Number(m.size||0);if(at>0)return _t(at);const jt=Number(m.length||0);return jt>0?zl(jt):"—"}),_(()=>_e(q,`fm-row ${ee()||J()?"fm-row-selected":""}`)),_(()=>Fe.checked=ee()),q})()},get children(){var q=mr(),ye=q.firstChild,Fe=ye.firstChild,we=ye.nextSibling,Ae=we.firstChild,Pe=Ae.firstChild,C=Pe.nextSibling,ae=we.nextSibling,Oe=ae.firstChild;return q.$$contextmenu=Je=>Bt(Je,m),Fe.addEventListener("change",()=>It(j)),Ae.$$click=()=>wt(m),e(Pe,n(Jl,{})),e(C,()=>m.name),Oe.$$click=Je=>Ut(Je,m),_(()=>_e(q,`fm-row ${ee()||J()?"fm-row-selected":""}`)),_(()=>Fe.checked=ee()),q}})}})}})}})),e(Xe,n(S,{get when(){return Ge(()=>!u())()&&(mt()>0||U()&&M())},get children(){var m=ir(),j=m.firstChild,J=j.nextSibling,ee=J.firstChild,q=ee.nextSibling,ye=q.nextSibling,Fe=ye.nextSibling,we=J.nextSibling,Ae=we.firstChild,Pe=Ae.nextSibling;return e(j,n(S,{get when(){return mt()>0},get fallback(){return hr()},get children(){return["Showing ",(()=>{var C=lr(),ae=C.firstChild;return e(C,()=>St()+1,ae),e(C,Ht,null),C})()," of"," ",(()=>{var C=nr();return e(C,()=>mt().toLocaleString()),C})(),(()=>{var C=rr(),ae=C.firstChild,Oe=ae.nextSibling,Je=Oe.nextSibling,$t=Je.nextSibling,at=$t.nextSibling,jt=at.nextSibling,yl=jt.nextSibling,sl=yl.nextSibling;return sl.nextSibling,e(C,()=>kt().length,Oe),e(C,()=>kt().length===1?"folder":"folders",$t),e(C,()=>bt().length,jt),e(C,()=>bt().length===1?"file":"files",sl),C})()]}})),ee.$$click=()=>c(1),q.$$click=()=>c(C=>Math.max(1,C-1)),e(J,n(Le,{get each(){return Gt()},children:C=>n(S,{when:typeof C=="number",get fallback(){return(()=>{var ae=$r();return e(ae,C),ae})()},get children(){var ae=vr();return ae.$$click=()=>c(C),e(ae,C),_(()=>_e(ae,`fm-page-btn ${C===Ze()?"fm-page-btn-active":""}`)),ae}})}),ye),ye.$$click=()=>c(C=>Math.min(qe(),C+1)),Fe.$$click=()=>c(qe()),e(we,n(S,{get when(){return Ge(()=>!!U())()&&M()},get children(){var C=or();return C.$$click=Ve,e(C,()=>Y()?"Loading more...":"Load More"),_(()=>C.disabled=Y()),C}}),Ae),Pe.addEventListener("change",C=>Jt(Number(C.currentTarget.value)||25)),e(Pe,n(Le,{each:[10,25,50,100,200],children:C=>(()=>{var ae=_r();return ae.value=C,e(ae,C),_(()=>ae.selected=I()===C),ae})()})),_(C=>{var ae=Ze()<=1,Oe=Ze()<=1,Je=Ze()>=qe(),$t=Ze()>=qe();return ae!==C.e&&(ee.disabled=C.e=ae),Oe!==C.t&&(q.disabled=C.t=Oe),Je!==C.a&&(ye.disabled=C.a=Je),$t!==C.o&&(Fe.disabled=C.o=$t),C},{e:void 0,t:void 0,a:void 0,o:void 0}),_(()=>Pe.value=I()),m}}),null),e(t,n(S,{get when(){return F()},get children(){var m=sr();return e(m,F),m}}),null),e(t,n($n,{get menuState(){return b()},get hostname(){return a()},get accountTitle(){return y()},get accounts(){return D()},get clipboardItem(){return z()},onClose:()=>fe(null),onCut:At,onCopy:Ot,onPaste:Pt,onCopyToHost:el,onSyncFolderDialog:m=>Ke(m),onDownloadToLocal:m=>void Vt(m),onRename:m=>he(m),onShareAction:tl,onPreview:ll,onDelete:m=>void Rt(m)}),null),e(t,n(S,{get when(){return xe()},children:m=>n(wn,{get item(){return m()},get hostname(){return a()},get accountTitle(){return y()},onClose:()=>he(null),onSuccess:j=>{E(`Renamed to "${j}"`),Se()}})}),null),e(t,n(S,{get when(){return De()},children:m=>n(Fn,{get item(){return m()},get hostname(){return a()},onClose:()=>ie(null),onCopyToast:E})}),null),e(t,n(S,{get when(){return R()},get children(){return n(Rn,{get hostname(){return a()},get accountTitle(){return y()},get currentFolderID(){return Be()},onClose:()=>Ce(!1),onComplete:Se})}}),null),e(t,n(S,{get when(){return Qe()},children:m=>n(Xn,{get srcFolder(){return m()},get srcHostname(){return a()},get srcAccountTitle(){return y()},get accounts(){return D()},onClose:()=>Ke(null),onStarted:(j,J)=>{j&&tt(j),T({text:`Starting ${J}...`,pct:3}),E(`Started ${J}`)},onSaved:j=>{E(j)}})}),null),_(()=>$e.value=ce()),_(()=>Te.checked=Nt()),t})()}gt(["click","input","contextmenu"]);var Cr=r('<button type=button class="text-slate-400 hover:text-slate-200 inline-flex items-center cursor-pointer"title="Clear filter">'),Sr=r("<span>⇄ Compare Folders"),Tr=r('<div class="flex flex-wrap items-center gap-2 mb-5">'),Fr=r('<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">'),zr=r('<div class="fm-accounts-view max-w-[1600px] mx-auto"><div class=fm-accounts-header><div><h1 class=fm-accounts-title><span class="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400"></span><span>Cloud Files &amp; Drives</span><span class=fm-config-pill><span class=fm-config-dot></span> </span></h1><p class=fm-accounts-sub>Select any connected cloud drive or host account to browse, organize, and transfer files.</p></div><div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto"><div class="fm-accounts-search-bar flex-1 sm:flex-initial"><span class="inline-flex text-slate-500"></span><input type=text placeholder="Filter by account or provider..."class=fm-accounts-search-input></div><button type=button class="px-3.5 py-2.5 rounded-xl bg-[#0D1424] hover:bg-slate-800/80 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"title="Refresh storage space across all connected drives"><span></span><span>Refresh Storage'),Dr=r("<button type=button><span></span><span>"),Mr=r('<div class="p-12 text-center text-slate-400 text-sm bg-[#0D1424] border border-slate-800/80 rounded-2xl"><svg class="animate-spin h-6 w-6 text-indigo-500 mx-auto mb-2"fill=none viewBox="0 0 24 24"><circle class=opacity-25 cx=12 cy=12 r=10 stroke=currentColor stroke-width=4></circle><path class=opacity-75 fill=currentColor d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><span>Loading connected cloud drives...'),Ir=r('<div class="p-12 text-center text-slate-400 bg-[#0D1424] border border-slate-800/80 rounded-2xl"><div class="flex justify-center mb-2 text-slate-600"></div><h3 class="text-sm font-bold text-slate-100 mb-1">No matching accounts</h3><p class="text-xs text-slate-500">'),Nr=r('<div class="group relative h-full bg-[#0D1424] hover:bg-[#111A30] border border-slate-800/90 hover:border-indigo-500/50 rounded-2xl p-5 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-indigo-500/10 flex flex-col"><div class="flex items-start justify-between gap-3"><div></div><span></span></div><div class="mt-3.5 space-y-1 min-w-0"><h3 class="text-[15px] font-bold text-slate-100 group-hover:text-indigo-300 transition-colors truncate"></h3><p class="text-[11px] text-slate-400 truncate"> · </p></div><div class="mt-4 flex-1 flex flex-col justify-end"></div><div class="mt-4 pt-3 border-t border-slate-800/75 flex items-center justify-between text-xs"><span class="text-slate-500 group-hover:text-slate-400 transition-colors font-medium">Explore Files</span><button type=button class="fm-acc-btn group-hover:bg-indigo-500 transition-all"><span>Open</span><span class="group-hover:translate-x-0.5 transition-transform">→'),Pr=r('<div class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]"><span class="inline-flex items-center gap-1.5 text-slate-300 font-medium"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Connected · Ready</span><span class="text-[10px] text-slate-500 font-mono">'),jr=r('<div class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]"><span class=text-slate-400>Quota unavailable</span><button type=button class="text-slate-400 hover:text-indigo-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"><span></span><span class="text-[10px] font-semibold">Retry'),Lr=r('<div class="bg-slate-900/65 p-3 rounded-xl border border-slate-800/80 space-y-2"><div class="flex items-center justify-between gap-2 text-[11px]"><span> free</span><div class="flex items-center gap-1.5 font-mono text-slate-400 shrink-0"><span>of </span><button type=button class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"title="Refresh drive storage quota"><span></span></button></div></div><div class="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden"><div></div></div><div class="flex items-center justify-between text-[10px] text-slate-400 font-mono"><span> used</span><span>%');const Rr=[{id:"all",label:"All Hosts"},{id:"cloud",label:"Cloud Drives"},{id:"object",label:"Object & S3"},{id:"video",label:"Video Hosts"},{id:"protocol",label:"FTP / Protocol"}],Hr=l=>l==="cloud"?"Cloud Drive":l==="object"?"Object Storage":l==="video"?"Video Host":l==="protocol"?"FTP / Network":"Remote Storage";function Er(){const l=D=>{Wt.value=D},a=ge(()=>{const D={all:pt.value.length};for(const z of pt.value)D[z.category]=(D[z.category]||0)+1;return D}),y=ge(()=>Rr.filter(D=>D.id==="all"||(a()[D.id]||0)>0));return(()=>{var D=zr(),z=D.firstChild,B=z.firstChild,oe=B.firstChild,V=oe.firstChild,ke=V.nextSibling,te=ke.nextSibling,K=te.firstChild,le=K.nextSibling,G=B.nextSibling,c=G.firstChild,I=c.firstChild,h=I.nextSibling,s=c.nextSibling,Q=s.firstChild;return e(V,()=>X.folder("w-5 h-5")),e(te,()=>pt.value.length,le),e(te,()=>pt.value.length===1?"Drive":"Drives",null),e(I,()=>X.search("w-3.5 h-3.5")),h.$$input=w=>{Lt.value=w.currentTarget.value},e(c,n(S,{get when(){return Lt.value},get children(){var w=Cr();return w.$$click=()=>{Lt.value=""},e(w,()=>X.close("w-3.5 h-3.5")),w}}),null),s.$$click=()=>void Yt(!0),e(Q,()=>X.refresh("w-3.5 h-3.5")),e(G,n(gl,{href:"/compare",class:"px-3.5 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors",title:"Open Dual-Pane Visual Folder Comparison",get children(){return Sr()}}),null),e(D,n(S,{get when(){return pt.value.length>0},get children(){var w=Tr();return e(w,n(Le,{get each(){return y()},children:p=>{const u=()=>rl.value===p.id;return(()=>{var N=Dr(),Y=N.firstChild,f=Y.nextSibling;return N.$$click=()=>{rl.value=p.id},e(Y,()=>p.label),e(f,()=>a()[p.id]||0),_(M=>{var g=`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${u()?"bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-500/20":"bg-[#0D1424] text-slate-400 hover:text-slate-200 border-slate-800/90 hover:border-slate-700"}`,U=`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${u()?"bg-white/20 text-white":"bg-slate-900 text-slate-400"}`;return g!==M.e&&_e(N,M.e=g),U!==M.t&&_e(f,M.t=U),M},{e:void 0,t:void 0}),N})()}})),w}}),null),e(D,n(S,{get when(){return!Dl.value},get fallback(){return Mr()},get children(){return n(S,{get when(){return dl.value.length>0},get fallback(){return(()=>{var w=Ir(),p=w.firstChild,u=p.nextSibling,N=u.nextSibling;return e(p,()=>X.folderOpen("w-10 h-10")),e(N,()=>Lt.value||rl.value!=="all"?"Try clearing your search filter or switching category tabs.":"No accounts configured yet. Add your first cloud or video host in Host Manager."),w})()},get children(){var w=Fr();return e(w,n(Le,{get each(){return dl.value},children:p=>{const u=()=>ml(p.hostname),N=()=>xl.value[`${p.hostname}-${p.title}`];return(()=>{var Y=Nr(),f=Y.firstChild,M=f.firstChild,g=M.nextSibling,U=f.nextSibling,W=U.firstChild,pe=W.nextSibling,Z=pe.firstChild,ce=U.nextSibling,H=ce.nextSibling,ne=H.firstChild,me=ne.nextSibling;return Y.$$click=()=>l(p),e(M,(()=>{var b=Ge(()=>typeof p.emoji=="function");return()=>b()?p.emoji("w-5 h-5"):u().icon("w-5 h-5")})()),e(g,()=>u().upperLabel),e(W,()=>p.title||p.label),e(pe,()=>p.serviceName,Z),e(pe,()=>Hr(p.category),null),e(ce,n(S,{get when(){const b=N();return b&&b.supported&&b.total_bytes>0?b:null},get fallback(){return n(S,{get when(){const b=N();return b&&b.supported&&b.error?b:null},get fallback(){return(()=>{var b=Pr(),fe=b.firstChild,xe=fe.nextSibling;return e(xe,()=>u().short),b})()},children:b=>(()=>{var fe=jr(),xe=fe.firstChild,he=xe.nextSibling,De=he.firstChild;return he.$$click=ie=>{ie.stopPropagation(),Yt(!0)},e(De,()=>X.refresh("w-3 h-3")),_(ie=>{var F=b().error,O=ct.value,re=b().error||"Retry drive storage quota",T=ct.value?"animate-spin inline-flex":"inline-flex";return F!==ie.e&&Re(fe,"title",ie.e=F),O!==ie.t&&(he.disabled=ie.t=O),re!==ie.a&&Re(he,"title",ie.a=re),T!==ie.o&&_e(De,ie.o=T),ie},{e:void 0,t:void 0,a:void 0,o:void 0}),fe})()})},children:b=>{const fe=()=>b().free_bytes<=0||b().used_percent>=95,xe=()=>!fe()&&b().used_percent>75,he=()=>fe()?"bg-rose-500":xe()?"bg-amber-500":"bg-emerald-500",De=()=>fe()?"text-rose-400":xe()?"text-amber-400":"text-emerald-400";return(()=>{var ie=Lr(),F=ie.firstChild,O=F.firstChild,re=O.firstChild,T=O.nextSibling,R=T.firstChild;R.firstChild;var Ce=R.nextSibling,Qe=Ce.firstChild,Ke=F.nextSibling,et=Ke.firstChild,tt=Ke.nextSibling,Ie=tt.firstChild,rt=Ie.firstChild,He=Ie.nextSibling,Ee=He.firstChild;return e(O,()=>ft(b().free_bytes),re),e(R,()=>ft(b().total_bytes),null),Ce.$$click=E=>{E.stopPropagation(),Yt(!0)},e(Qe,()=>X.refresh("w-3 h-3")),e(Ie,()=>ft(b().used_bytes),rt),e(He,()=>b().used_percent.toFixed(1),Ee),_(E=>{var Be=`font-bold font-mono truncate ${De()}`,Ye=ct.value,We=ct.value?"animate-spin inline-flex text-indigo-400":"inline-flex",Ve=`h-1.5 rounded-full transition-all ${he()}`,Se=`${Math.min(100,Math.max(2,b().used_percent))}%`;return Be!==E.e&&_e(O,E.e=Be),Ye!==E.t&&(Ce.disabled=E.t=Ye),We!==E.a&&_e(Qe,E.a=We),Ve!==E.o&&_e(et,E.o=Ve),Se!==E.i&&bl(et,"width",E.i=Se),E},{e:void 0,t:void 0,a:void 0,o:void 0,i:void 0}),ie})()}})),me.$$click=b=>{b.stopPropagation(),l(p)},_(b=>{var fe=`Open ${p.title||p.label} (${p.serviceName})`,xe=`h-11 w-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shrink-0 ${u().cls}`,he=`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${u().cls}`,De=p.title||p.label;return fe!==b.e&&Re(Y,"title",b.e=fe),xe!==b.t&&_e(M,b.t=xe),he!==b.a&&_e(g,b.a=he),De!==b.o&&Re(W,"title",b.o=De),b},{e:void 0,t:void 0,a:void 0,o:void 0}),Y})()}})),w}})}}),null),_(w=>{var p=ct.value,u=ct.value?"animate-spin inline-flex text-indigo-400":"inline-flex text-slate-400";return p!==w.e&&(s.disabled=w.e=p),u!==w.t&&_e(Q,w.t=u),w},{e:void 0,t:void 0}),_(()=>h.value=Lt.value),D})()}gt(["input","click"]);var Br=r("<div class=bg-[#0B0F19] style=height:100%;display:flex;flex-direction:column;min-height:100%;overflow-y:auto><style>"),Ur=r('<div class=fm-detail-header><div style=display:flex;align-items:center;gap:12px><button class=fm-back-btn title="Back to accounts table list">← Back to Accounts</button><div style=display:flex;align-items:center;gap:8px><span style=display:inline-flex;align-items:center;color:#818cf8></span><h2 style=font-size:15px;font-weight:800;color:#f8fafc;margin:0></h2><span></span></div></div><div style=display:flex;align-items:center;gap:10px><span style=font-size:11px;color:#94a3b8;font-weight:600>Switch Account:</span><select class=fm-account-selector>'),Ar=r("<div style=flex:1;overflow:auto>"),Or=r('<div class="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono"><span class="text-emerald-400 font-bold"> free</span><span class=text-slate-600>/</span><span class=text-slate-300></span><div class="w-12 h-1.5 rounded-full bg-slate-950 overflow-hidden"><div></div></div><button type=button class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"title="Refresh drive storage quota"><span>'),Vr=r("<option> (<!>)");function Wr(){il(()=>{Ml()});const l=y=>{Nl(y)},a=()=>{Wt.value=null};return(()=>{var y=Br(),D=y.firstChild;return e(D,Pl),e(y,n(S,{get when(){return Wt.value},keyed:!0,get fallback(){return n(al,{name:"AccountsDirectory",variant:"inline",get children(){return n(Er,{})}})},children:z=>[(()=>{var B=Ur(),oe=B.firstChild,V=oe.firstChild,ke=V.nextSibling,te=ke.firstChild,K=te.nextSibling,le=K.nextSibling,G=oe.nextSibling,c=G.firstChild,I=c.nextSibling;return V.$$click=a,e(te,(()=>{var h=Ge(()=>typeof z.emoji=="function");return()=>h()?z.emoji("w-4 h-4"):z.emoji})()),e(K,()=>z.title||z.label),e(le,()=>z.serviceName),e(G,n(S,{get when(){const h=xl.value[`${z.hostname}-${z.title}`];return h&&h.supported&&h.total_bytes>0?h:null},children:h=>(()=>{var s=Or(),Q=s.firstChild,w=Q.firstChild,p=Q.nextSibling,u=p.nextSibling,N=u.nextSibling,Y=N.firstChild,f=N.nextSibling,M=f.firstChild;return e(Q,()=>ft(h().free_bytes),w),e(u,()=>ft(h().total_bytes)),f.$$click=()=>void Yt(!0),e(M,()=>X.refresh("w-3 h-3")),_(g=>{var U=`Used: ${ft(h().used_bytes)} · Free: ${ft(h().free_bytes)} · Total: ${ft(h().total_bytes)} (${h().used_percent.toFixed(1)}% used)`,W=`h-1.5 rounded-full ${h().used_percent>90?"bg-rose-500":h().used_percent>75?"bg-amber-500":"bg-emerald-500"}`,pe=`${Math.min(100,Math.max(1,h().used_percent))}%`,Z=ct.value,ce=ct.value?"animate-spin inline-flex text-indigo-400":"inline-flex";return U!==g.e&&Re(s,"title",g.e=U),W!==g.t&&_e(Y,g.t=W),pe!==g.a&&bl(Y,"width",g.a=pe),Z!==g.o&&(f.disabled=g.o=Z),ce!==g.i&&_e(M,g.i=ce),g},{e:void 0,t:void 0,a:void 0,o:void 0,i:void 0}),s})()}),c),e(G,n(gl,{href:"/compare",class:"fm-back-btn",style:"text-decoration:none;border-color:rgba(99,102,241,0.45);color:#c7d2fe;",title:"Open Dual-Pane Visual Folder Comparison",children:"⇄ Compare Folders"}),c),I.addEventListener("change",h=>{const s=pt.value.find(Q=>Q.key===h.currentTarget.value);s&&(Wt.value=s)}),e(I,n(Le,{get each(){return pt.value},children:h=>(()=>{var s=Vr(),Q=s.firstChild,w=Q.nextSibling;return w.nextSibling,e(s,()=>h.title||h.label,Q),e(s,()=>h.serviceName,w),_(()=>s.selected=h.key===z.key),_(()=>s.value=h.key),s})()})),_(()=>_e(le,`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${ml(z.hostname).cls}`)),_(()=>I.value=z.key),B})(),(()=>{var B=Ar();return e(B,n(al,{get name(){return`CloudExplorer:${z.hostname}`},get resetKey(){return z.key},variant:"inline",get children(){return n(kr,{get hostname(){return z.hostname},get accountTitle(){return z.title},get accounts(){return pt.value},get clipboardItem(){return Il.value},setClipboardItem:l})}})),B})()]}),null),y})()}gt(["click"]);export{Wr as VideoFileManager,Wr as VideoFileManagerPage,Wr as default};
