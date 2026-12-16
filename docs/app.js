(() => {
  const SLIDES = [
    {
      title: "All-In-One Dashboard",
      url: "Uploader Plus — Dashboard",
      src: "./screenshots/dashboard.svg",
      desc: "See your live download & upload speeds, active tasks, free disk space, and auto-upload status at a single glance.",
      badges: [
        { text: "Live Speeds", cls: "" },
        { text: "Disk Monitor", cls: "cap-emerald" },
        { text: "Light & Dark Mode", cls: "cap-blue" },
      ],
    },
    {
      title: "Fast Download Manager & BitTorrent",
      url: "Uploader Plus — Download Manager",
      src: "./screenshots/download-manager.svg",
      desc: "Download files in up to 32 parallel parts, grab videos from 40+ sites, add magnet/torrent links, or pull cloud files directly to your PC.",
      badges: [
        { text: "32x Multi-Part Speed", cls: "" },
        { text: "Torrents & Video Links", cls: "cap-emerald" },
        { text: "Pause & Resume", cls: "cap-amber" },
      ],
    },
    {
      title: "Auto-Upload Rules & Upload Queue",
      url: "Uploader Plus — Auto Motion",
      src: "./screenshots/upload-automotion.svg",
      desc: "Automatically upload finished downloads to your favorite cloud & video accounts with automatic backup failover and safe local cleanup.",
      badges: [
        { text: "Backup Failover", cls: "" },
        { text: "Auto-Cleanup Guard", cls: "cap-emerald" },
        { text: "Multi-Host Uploads", cls: "cap-blue" },
      ],
    },
    {
      title: "Cloud, S3 & Video Accounts Manager",
      url: "Uploader Plus — Host Manager",
      src: "./screenshots/host-manager.svg",
      desc: "Connect unlimited accounts across 50+ cloud, video, encrypted, and 33 S3-compatible providers with 1-click sign-in and live storage quotas.",
      badges: [
        { text: "50+ Providers", cls: "" },
        { text: "Live Quotas", cls: "cap-emerald" },
        { text: "33 S3 Hosts", cls: "cap-amber" },
      ],
    },
    {
      title: "Local Files, Cloud Copy & Folder Sync",
      url: "Uploader Plus — Files & Cloud Copy",
      src: "./screenshots/file-explorer.svg",
      desc: "Browse local & cloud folders, copy files or entire folders between clouds, watch folders with Task Runner (Beta), and stream URLs straight to cloud.",
      badges: [
        { text: "Cloud-to-Cloud Copy", cls: "" },
        { text: "Folder Sync & Watch", cls: "cap-emerald" },
        { text: "Zero-Disk URL Mirror", cls: "cap-amber" },
      ],
    },
    {
      title: "Visual Folder Comparison & Dual-Pane Manager",
      url: "Uploader Plus — Folder Compare",
      src: "./screenshots/folder-compare.svg",
      desc: "Compare Local and Cloud folders side by side, filter Left Only / Right Only / Different / Identical files, copy skipping duplicates, or launch Recursive Sync.",
      badges: [
        { text: "Local ↔ Cloud Diff", cls: "" },
        { text: "Copy (Skip if Exists)", cls: "cap-emerald" },
        { text: "Recursive Sync", cls: "cap-amber" },
      ],
    },
    {
      title: "Easy Settings, Speed Schedules & Security",
      url: "Uploader Plus — Settings",
      src: "./screenshots/settings-security.svg",
      desc: "Set speed limits & overnight schedules, lock your dashboard with a password, enable Start on PC Boot, and update in one click.",
      badges: [
        { text: "Speed Schedules", cls: "" },
        { text: "1-Click Updates", cls: "cap-emerald" },
        { text: "Password Lock", cls: "cap-blue" },
      ],
    },
  ];

  // All 51 supported providers (10 Cloud Drives + 33 S3 Compatible + 5 Video Hosts + 3 FTP & CDN)
  const PROVIDERS = [
    // Cloud Drives (10)
    { name: "Google Drive", short: "GD", cat: "cloud", auth: "1-Click OAuth", featured: true },
    { name: "Microsoft OneDrive", short: "OD", cat: "cloud", auth: "1-Click OAuth", featured: true },
    { name: "Dropbox", short: "DBX", cat: "cloud", auth: "1-Click OAuth", featured: true },
    { name: "Proton Drive", short: "PD", cat: "cloud", auth: "SRP + 2FA E2EE", featured: true },
    { name: "Telegram Cloud", short: "TG", cat: "cloud", auth: "MTProto OTP", featured: true },
    { name: "MEGA", short: "MEGA", cat: "cloud", auth: "Encrypted Login", featured: true },
    { name: "pCloud", short: "PC", cat: "cloud", auth: "1-Click OAuth", featured: true },
    { name: "PikPak", short: "PP", cat: "cloud", auth: "PAT / Account", featured: true },
    { name: "PikPak Share", short: "PKS", cat: "cloud", auth: "Share Link", featured: false },
    { name: "TeraBox", short: "TB", cat: "cloud", auth: "Cookie Login", featured: true },

    // S3 Compatible (33)
    { name: "Amazon S3", short: "AWS", cat: "s3", auth: "Access Keys", featured: true },
    { name: "Cloudflare R2", short: "R2", cat: "s3", auth: "Access Keys", featured: true },
    { name: "Wasabi", short: "WSB", cat: "s3", auth: "Access Keys", featured: true },
    { name: "MinIO", short: "MIO", cat: "s3", auth: "Access Keys", featured: true },
    { name: "DigitalOcean Spaces", short: "DO", cat: "s3", auth: "Access Keys", featured: true },
    { name: "Google Cloud Storage S3", short: "GCS", cat: "s3", auth: "Access Keys", featured: true },
    { name: "Storj", short: "STJ", cat: "s3", auth: "Access Keys", featured: true },
    { name: "IDrive e2", short: "E2", cat: "s3", auth: "Access Keys", featured: true },
    { name: "Scaleway", short: "SCW", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Linode", short: "LIN", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Huawei OBS", short: "OBS", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Alibaba Cloud OSS", short: "OSS", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Tencent Cloud COS", short: "COS", cat: "s3", auth: "Access Keys", featured: false },
    { name: "IBM COS", short: "IBM", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Synology C2", short: "C2", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Seagate Lyve", short: "LYV", cat: "s3", auth: "Access Keys", featured: false },
    { name: "IONOS", short: "ION", cat: "s3", auth: "Access Keys", featured: false },
    { name: "StackPath", short: "STP", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Ceph", short: "CPH", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Arvan", short: "ARV", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Selectel", short: "SEL", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Outscale", short: "OUT", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Magalu", short: "MGL", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Leviia", short: "LEV", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Liara", short: "LIR", cat: "s3", auth: "Access Keys", featured: false },
    { name: "RackCorp", short: "RCK", cat: "s3", auth: "Access Keys", featured: false },
    { name: "SeaweedFS", short: "SWF", cat: "s3", auth: "Access Keys", featured: false },
    { name: "DreamHost", short: "DRM", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Petabox", short: "PTB", cat: "s3", auth: "Access Keys", featured: false },
    { name: "China Mobile", short: "CMCC", cat: "s3", auth: "Keys + Region", featured: false },
    { name: "Qiniu", short: "QNU", cat: "s3", auth: "Keys + Region", featured: false },
    { name: "Custom S3 Server", short: "S3+", cat: "s3", auth: "Access Keys", featured: false },
    { name: "Other S3 Compatible", short: "S3", cat: "s3", auth: "Access Keys", featured: false },

    // Video Hosts (5)
    { name: "Doodstream", short: "DOOD", cat: "video", auth: "API Key", featured: true },
    { name: "Streamtape", short: "ST", cat: "video", auth: "Login + Key", featured: true },
    { name: "VOE (voe.sx)", short: "VOE", cat: "video", auth: "API Key", featured: false },
    { name: "LuluStream", short: "LULU", cat: "video", auth: "API Key", featured: false },
    { name: "MixDrop", short: "MD", cat: "video", auth: "Email + Key", featured: false },

    // FTP & CDN (3)
    { name: "FTP / FTPS", short: "FTP", cat: "network", auth: "Host + Login", featured: true },
    { name: "Akamai NetStorage", short: "NS", cat: "network", auth: "Key + Secret", featured: false },
    { name: "Cloudinary", short: "CLD", cat: "network", auth: "API Key", featured: false },
  ];

  // --- Theme Switcher (Light default, optional Dark Mode) ---
  const themeToggle = document.getElementById("themeToggle");
  try {
    const savedTheme = localStorage.getItem("up_docs_theme");
    if (savedTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch (_) {
    // ignore storage access errors
  }

  themeToggle?.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem("up_docs_theme", "light"); } catch (_) { /* ignore */ }
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      try { localStorage.setItem("up_docs_theme", "dark"); } catch (_) { /* ignore */ }
    }
  });

  // --- Mobile Navbar Toggle ---
  const navbar = document.getElementById("navbar");
  const navToggle = document.getElementById("navToggle");
  if (navToggle && navbar) {
    navToggle.addEventListener("click", () => {
      navbar.classList.toggle("mobile-open");
    });
    navbar.querySelectorAll(".nav-links a").forEach((link) => {
      link.addEventListener("click", () => navbar.classList.remove("mobile-open"));
    });
  }

  // --- Motion Setup (GSAP if loaded, graceful fallback otherwise) ---
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const gsapLib = typeof window !== "undefined" ? window.gsap : null;
  const scrollTriggerPlugin = typeof window !== "undefined" ? window.ScrollTrigger : null;
  const useGSAP = Boolean(!prefersReducedMotion && gsapLib);
  if (useGSAP && scrollTriggerPlugin) {
    gsapLib.registerPlugin(scrollTriggerPlugin);
  }

  // --- Supported Providers Filterable & Searchable Grid ---
  const hostsGrid = document.getElementById("hostsGrid");
  const hostFilterBtns = Array.from(document.querySelectorAll("#hostFilterBar [data-host-filter]"));
  const providerSearch = document.getElementById("providerSearch");
  const toggleAllBtn = document.getElementById("toggleAllProvidersBtn");
  let activeHostFilter = "all";
  let showAllProviders = false;

  const CAT_LABELS = {
    cloud: "Cloud Drive",
    s3: "S3 Object",
    video: "Video Host",
    network: "FTP / CDN",
  };

  function renderProviders() {
    if (!hostsGrid) return;
    const query = (providerSearch?.value || "").trim().toLowerCase();
    let items = activeHostFilter === "all"
      ? PROVIDERS
      : PROVIDERS.filter((p) => p.cat === activeHostFilter);

    if (query) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.short.toLowerCase().includes(query) ||
          p.auth.toLowerCase().includes(query) ||
          (CAT_LABELS[p.cat] || "").toLowerCase().includes(query)
      );
    }

    const shouldCollapse = activeHostFilter === "all" && !query && !showAllProviders;
    const visible = shouldCollapse ? items.filter((p) => p.featured) : items;

    if (toggleAllBtn) {
      if (activeHostFilter === "all" && !query) {
        toggleAllBtn.style.display = "";
        toggleAllBtn.textContent = showAllProviders
          ? "Show Featured Providers"
          : `Show All ${PROVIDERS.length} Providers`;
      } else {
        toggleAllBtn.style.display = "none";
      }
    }

    if (visible.length === 0) {
      hostsGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px;color:var(--text-muted);font-size:0.9rem;">No providers matched "${query.replace(/[<>&"]/g, "")}".</div>`;
      return;
    }

    hostsGrid.innerHTML = visible
      .map(
        (p) => `
      <div class="provider-tile">
        <div class="provider-tile-head">
          <span class="provider-icon-badge tone-${p.cat}">${p.short}</span>
          <span class="provider-tile-name">${p.name}</span>
        </div>
        <div class="provider-tile-meta">
          <span>${CAT_LABELS[p.cat] || p.cat}</span>
          <span class="provider-auth-tag">${p.auth}</span>
        </div>
      </div>`
      )
      .join("");

    if (useGSAP) {
      gsapLib.fromTo(
        hostsGrid.querySelectorAll(".provider-tile"),
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.015, ease: "power2.out", clearProps: "transform,opacity" }
      );
    }
  }

  hostFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeHostFilter = btn.dataset.hostFilter || "all";
      hostFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderProviders();
    });
  });

  providerSearch?.addEventListener("input", () => renderProviders());
  toggleAllBtn?.addEventListener("click", () => {
    showAllProviders = !showAllProviders;
    renderProviders();
  });
  renderProviders();

  // --- Showcase Gallery & Lightbox ---
  let activeSlide = 0;
  const showcaseImg = document.getElementById("showcaseImg");
  const showcaseUrl = document.getElementById("showcaseUrl");
  const showcaseTitle = document.getElementById("showcaseTitle");
  const showcaseDesc = document.getElementById("showcaseDesc");
  const showcaseBadges = document.getElementById("showcaseBadges");
  const tabBtns = Array.from(document.querySelectorAll("#showcaseTabs [data-slide]"));
  const thumbBtns = Array.from(document.querySelectorAll("#showcaseThumbs [data-slide]"));

  function renderSlide(index) {
    const nextIdx = (index + SLIDES.length) % SLIDES.length;
    const changed = nextIdx !== activeSlide;
    activeSlide = nextIdx;
    const s = SLIDES[activeSlide];
    if (showcaseImg) {
      if (changed && useGSAP) {
        gsapLib.to(showcaseImg, {
          opacity: 0.15,
          duration: 0.14,
          ease: "power2.in",
          onComplete: () => {
            showcaseImg.src = s.src;
            showcaseImg.alt = s.title;
            gsapLib.to(showcaseImg, { opacity: 1, duration: 0.28, ease: "power2.out", clearProps: "opacity" });
          },
        });
      } else if (changed) {
        showcaseImg.classList.add("is-switching");
        setTimeout(() => {
          showcaseImg.src = s.src;
          showcaseImg.alt = s.title;
          showcaseImg.classList.remove("is-switching");
        }, 120);
      } else {
        showcaseImg.src = s.src;
        showcaseImg.alt = s.title;
      }
    }
    if (showcaseUrl) showcaseUrl.textContent = s.url;
    if (showcaseTitle) showcaseTitle.textContent = s.title;
    if (showcaseDesc) showcaseDesc.textContent = s.desc;
    if (showcaseBadges) {
      showcaseBadges.innerHTML = s.badges
        .map((b) => `<span class="cap-badge ${b.cls}">${b.text}</span>`)
        .join("");
    }
    tabBtns.forEach((btn) => btn.classList.toggle("active", Number(btn.dataset.slide) === activeSlide));
    thumbBtns.forEach((btn) => btn.classList.toggle("active", Number(btn.dataset.slide) === activeSlide));
  }

  tabBtns.forEach((btn) => btn.addEventListener("click", () => renderSlide(Number(btn.dataset.slide))));
  thumbBtns.forEach((btn) => btn.addEventListener("click", () => renderSlide(Number(btn.dataset.slide))));

  // Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxTitle = document.getElementById("lightboxTitle");
  let lightboxIndex = 0;

  function openLightbox(idx) {
    lightboxIndex = (idx + SLIDES.length) % SLIDES.length;
    const s = SLIDES[lightboxIndex];
    if (lightboxImg) {
      lightboxImg.src = s.src;
      lightboxImg.alt = s.title;
    }
    if (lightboxTitle) lightboxTitle.textContent = `${s.title} (${lightboxIndex + 1}/${SLIDES.length})`;
    lightbox?.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lightbox?.classList.remove("open");
    document.body.style.overflow = "";
  }

  document.getElementById("showcaseZoomBtn")?.addEventListener("click", () => openLightbox(activeSlide));
  document.getElementById("showcaseViewport")?.addEventListener("click", () => openLightbox(activeSlide));
  document.querySelectorAll("[data-zoom-index]").forEach((el) => {
    const trigger = () => openLightbox(Number(el.dataset.zoomIndex || 0));
    el.addEventListener("click", trigger);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        trigger();
      }
    });
  });

  document.getElementById("lightboxPrev")?.addEventListener("click", () => openLightbox(lightboxIndex - 1));
  document.getElementById("lightboxNext")?.addEventListener("click", () => openLightbox(lightboxIndex + 1));
  document.getElementById("lightboxClose")?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (!lightbox?.classList.contains("open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") openLightbox(lightboxIndex - 1);
    if (e.key === "ArrowRight") openLightbox(lightboxIndex + 1);
  });

  // --- OS Setup Tabs & Hero OS Jump Links ---
  const setupTabBtns = Array.from(document.querySelectorAll("#setupTabs [data-setup]"));
  const setupPanels = Array.from(document.querySelectorAll("[data-setup-panel]"));

  function activateSetupTab(target) {
    setupTabBtns.forEach((b) => b.classList.toggle("active", b.dataset.setup === target));
    setupPanels.forEach((p) => p.classList.toggle("active", p.dataset.setupPanel === target));
  }

  setupTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => activateSetupTab(btn.dataset.setup));
  });

  document.querySelectorAll("[data-jump-setup]").forEach((link) => {
    link.addEventListener("click", () => {
      const target = link.dataset.jumpSetup;
      if (target) activateSetupTab(target);
    });
  });

  // --- Copy Code Buttons ---
  document.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const wrap = btn.closest(".code-wrap");
      const code = wrap?.querySelector("pre code")?.textContent || "";
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = "Copied ✓";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("copied");
        }, 1800);
      } catch (_) {
        btn.textContent = "Failed";
      }
    });
  });

  // --- Docs Live Search & Active TOC ---
  const docsSearch = document.getElementById("docsSearch");
  const docCards = Array.from(document.querySelectorAll("[data-doc-card]"));
  const docNavLinks = Array.from(document.querySelectorAll("#docsNav a"));

  docsSearch?.addEventListener("input", () => {
    const q = docsSearch.value.trim().toLowerCase();
    docCards.forEach((card) => {
      card.style.display = !q || card.textContent.toLowerCase().includes(q) ? "" : "none";
    });
  });

  if ("IntersectionObserver" in window && docCards.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (!visible) return;
        const id = visible.target.id;
        docNavLinks.forEach((a) => {
          a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
        });
      },
      { rootMargin: "-20% 0px -65% 0px" }
    );
    docCards.forEach((c) => observer.observe(c));
  }

  // --- Subtle GSAP Entrance Animations ---
  if (useGSAP) {
    const heroTl = gsapLib.timeline({ defaults: { ease: "power3.out" } });
    heroTl
      .from(".hero-copy > *", { opacity: 0, y: 18, duration: 0.5, stagger: 0.06, clearProps: "transform,opacity" })
      .from(".hero-window", { opacity: 0, y: 24, scale: 0.985, duration: 0.65, clearProps: "transform,opacity" }, "-=0.35")
      .from(".demo-float-card", { opacity: 0, y: 14, duration: 0.45, clearProps: "transform,opacity" }, "-=0.25");

    if (scrollTriggerPlugin) {
      gsapLib.utils.toArray(".feature-row").forEach((row) => {
        gsapLib.from(row, {
          opacity: 0,
          y: 26,
          duration: 0.6,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: row,
            start: "top 86%",
            once: true,
          },
        });
      });
    }
  }
})();
