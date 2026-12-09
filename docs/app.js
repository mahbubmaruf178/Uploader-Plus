(() => {
  const SLIDES = [
    {
      title: "System Command Dashboard",
      url: "http://localhost:8080/dashboard",
      src: "./screenshots/dashboard.svg",
      desc: "Real-time CPU, RAM, Disk, and transfer telemetry alongside live SQLite download/upload summaries and AutoMotion status.",
      badges: [
        { text: "SQLite WAL", cls: "" },
        { text: "Live Telemetry", cls: "badge-emerald" },
        { text: "SockR WS", cls: "badge-sky" },
      ],
    },
    {
      title: "Unified Download Manager + Segment Inspector",
      url: "http://localhost:8080/download",
      src: "./screenshots/download-manager.svg",
      desc: "Manage multi-segment HTTP/HLS downloads and BitTorrent tasks with live worker bars, peer metrics, and expired URL refresh.",
      badges: [
        { text: "32x Dynamic Split", cls: "" },
        { text: "BitTorrent + HLS", cls: "badge-emerald" },
        { text: "Crash Recovery", cls: "badge-amber" },
      ],
    },
    {
      title: "AutoMotion Pipeline & Unified Upload Queue",
      url: "http://localhost:8080/automotion",
      src: "./screenshots/upload-automotion.svg",
      desc: "Route completed files automatically across configured Host Manager accounts by extension with zero-copy streaming and safe cleanup.",
      badges: [
        { text: "Multi-Target Fan-Out", cls: "" },
        { text: "Zero-Copy Stream", cls: "badge-emerald" },
        { text: "Cloud-to-Cloud Copy", cls: "badge-sky" },
      ],
    },
    {
      title: "Host Manager & OAuth 2.0 Credential Vault",
      url: "http://localhost:8080/host",
      src: "./screenshots/host-manager.svg",
      desc: "Configure 20 native Go cloud & video drivers with one-click OAuth 2.0 capture, live connection verification, and JSON backup.",
      badges: [
        { text: "20 Native Drivers", cls: "" },
        { text: "OAuth 2.0 + CSRF", cls: "badge-emerald" },
        { text: "Import / Export", cls: "badge-sky" },
      ],
    },
    {
      title: "Local & Remote Cloud File Explorer",
      url: "http://localhost:8080/files",
      src: "./screenshots/file-explorer.svg",
      desc: "Symlink-jailed local file explorer and cursor-paginated Cloud Host Files manager ({ pagination, list } with Load More, sorting) plus inline HTTP 206 streaming and validated cross-host clipboard.",
      badges: [
        { text: "Cursor Pagination", cls: "" },
        { text: "Validated Copy", cls: "badge-emerald" },
        { text: "HTTP 206 Range Seek", cls: "badge-amber" },
      ],
    },
    {
      title: "Engine Settings, Startup, Updates & Diagnostics",
      url: "http://localhost:8080/settings",
      src: "./screenshots/settings-security.svg",
      desc: "Hot-reload config.toml settings, configure PC boot autorun, trigger manual GitHub Releases updates, inspect UI Diagnostics, and switch Dark/White themes.",
      badges: [
        { text: "Dark / White Theme", cls: "" },
        { text: "Manual Updates", cls: "badge-emerald" },
        { text: "UI Diagnostics", cls: "badge-sky" },
      ],
    },
  ];

  const HOSTS = [
    { name: "Google Drive", cat: "cloud", auth: "OAuth 2.0", caps: "Resumable chunked upload, folder browse, rename/delete", path: "pkg/driver/google_drive" },
    { name: "Microsoft OneDrive", cat: "cloud", auth: "OAuth 2.0 Graph", caps: "Large-file upload sessions, token rotation, browse", path: "pkg/driver/onedrive" },
    { name: "Dropbox", cat: "cloud", auth: "OAuth 2.0", caps: "Chunked session upload, ASCII-safe API args, browse", path: "pkg/driver/dropbox" },
    { name: "pCloud", cat: "cloud", auth: "OAuth / Login", caps: "Multi-region upload, folder management, direct links", path: "pkg/driver/pcloud" },
    { name: "MEGA", cat: "cloud", auth: "Native Crypto", caps: "End-to-end encrypted native MEGA protocol upload", path: "pkg/driver/mega" },
    { name: "Proton Drive", cat: "cloud", auth: "Encrypted Auth", caps: "Encrypted block upload, revision commit, token refresh", path: "pkg/driver/protondrive" },
    { name: "PikPak", cat: "cloud", auth: "Account / OAuth", caps: "Direct upload, hash deduplication, remote browse", path: "pkg/driver/pikpak" },
    { name: "PikPak Share", cat: "cloud", auth: "Share ID", caps: "Public/protected share ingestion & listing", path: "pkg/driver/pikpak" },
    { name: "TeraBox", cat: "cloud", auth: "Cookie / NDUS", caps: "Zero-copy superfile2 upload & file creation", path: "pkg/driver/terabox" },
    { name: "Cloudflare R2", cat: "s3", auth: "S3 SigV4", caps: "Multipart upload, auto-abort on cancel, zero egress", path: "pkg/driver/cloudflare_r2" },
    { name: "Amazon S3", cat: "s3", auth: "S3 SigV4", caps: "Multipart streaming upload & S3-compatible endpoints", path: "pkg/driver/s3" },
    { name: "Storj DCS", cat: "s3", auth: "S3 Gateway", caps: "Decentralized S3-compatible multipart storage", path: "pkg/driver/storj" },
    { name: "Streamtape", cat: "video", auth: "Login + Key", caps: "Direct streaming upload, remote folders & embeds", path: "pkg/driver/streamtape" },
    { name: "Doodstream", cat: "video", auth: "API Key", caps: "Direct upload, remote file manager & watch URLs", path: "pkg/driver/doodstream" },
    { name: "VOE (voe.sx)", cat: "video", auth: "API Key", caps: "Streaming multipart upload & remote file management", path: "pkg/driver/voe" },
    { name: "LuluStream", cat: "video", auth: "API Key", caps: "Direct API & FTP upload, exact duplicate checks", path: "pkg/driver/lulustream" },
    { name: "MixDrop", cat: "video", auth: "Email + Key", caps: "Direct video streaming upload & folder listing", path: "pkg/driver/mixdrop" },
    { name: "FTP / FTPS", cat: "network", auth: "User / Pass / TLS", caps: "Pure Go FTP/Explicit FTPS passive streaming upload", path: "pkg/driver/ftp" },
    { name: "Akamai NetStorage", cat: "network", auth: "Key + Secret", caps: "Enterprise CDN HTTP/FTP asset delivery", path: "pkg/driver/netstorage" },
    { name: "Cloudinary", cat: "network", auth: "API Key + Secret", caps: "Media CDN upload, presets & folder routing", path: "pkg/driver/cloudinary" },
  ];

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

  // --- Showcase Gallery & Lightbox ---
  let activeSlide = 0;
  const showcaseImg = document.getElementById("showcaseImg");
  const showcaseUrl = document.getElementById("showcaseUrl");
  const showcaseTitle = document.getElementById("showcaseTitle");
  const showcaseDesc = document.getElementById("showcaseDesc");
  const showcaseBadges = document.getElementById("showcaseBadges");
  const tabBtns = Array.from(document.querySelectorAll("#showcaseTabs [data-slide]"));
  const thumbBtns = Array.from(document.querySelectorAll("#showcaseThumbs [data-slide]"));

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const gsapLib = typeof window !== "undefined" ? window.gsap : null;
  const scrollTriggerPlugin = typeof window !== "undefined" ? window.ScrollTrigger : null;
  const useGSAP = Boolean(!prefersReducedMotion && gsapLib);
  if (useGSAP) {
    document.documentElement.classList.add("gsap-ready");
    if (scrollTriggerPlugin) {
      gsapLib.registerPlugin(scrollTriggerPlugin);
    }
  }

  function renderSlide(index) {
    const nextIdx = (index + SLIDES.length) % SLIDES.length;
    const changed = nextIdx !== activeSlide;
    activeSlide = nextIdx;
    const s = SLIDES[activeSlide];
    if (showcaseImg) {
      if (changed && useGSAP) {
        gsapLib.to(showcaseImg, {
          opacity: 0.12,
          scale: 0.985,
          duration: 0.14,
          ease: "power2.in",
          onComplete: () => {
            showcaseImg.src = s.src;
            showcaseImg.alt = s.title;
            gsapLib.fromTo(
              showcaseImg,
              { opacity: 0.12, scale: 0.985 },
              { opacity: 1, scale: 1, duration: 0.32, ease: "power3.out", clearProps: "transform,opacity" }
            );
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
        .map((b) => `<span class="badge ${b.cls}">${b.text}</span>`)
        .join("");
    }
    if (changed && useGSAP && showcaseTitle) {
      gsapLib.fromTo(
        [showcaseTitle, showcaseDesc, showcaseBadges].filter(Boolean),
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.04, ease: "power2.out", clearProps: "transform,opacity" }
      );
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
    if (useGSAP && lightbox) {
      const inner = lightbox.querySelector(".lightbox-inner");
      gsapLib.fromTo(lightbox, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power2.out" });
      if (inner) {
        gsapLib.fromTo(
          inner,
          { opacity: 0, y: 18, scale: 0.95 },
          { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(1.25)", clearProps: "transform,opacity" }
        );
      }
    }
  }

  function closeLightbox() {
    lightbox?.classList.remove("open");
    document.body.style.overflow = "";
  }

  document.getElementById("showcaseZoomBtn")?.addEventListener("click", () => openLightbox(activeSlide));
  document.getElementById("showcaseViewport")?.addEventListener("click", () => openLightbox(activeSlide));
  document.querySelectorAll("[data-zoom-index]").forEach((el) => {
    el.addEventListener("click", () => openLightbox(Number(el.dataset.zoomIndex || 0)));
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

  // --- 20 Hosts Filterable Grid ---
  const hostsGrid = document.getElementById("hostsGrid");
  const hostFilterBtns = Array.from(document.querySelectorAll("#hostFilterBar [data-host-filter]"));

  function renderHosts(filter = "all") {
    if (!hostsGrid) return;
    const items = filter === "all" ? HOSTS : HOSTS.filter((h) => h.cat === filter);
    hostsGrid.innerHTML = items
      .map(
        (h, idx) => `
      <div class="host-card${useGSAP ? "" : " motion-reveal"}" style="--reveal-delay:${Math.min(idx * 30, 360)}ms">
        <div class="host-top">
          <span class="host-name">${h.name}</span>
          <span class="host-cat">${h.auth}</span>
        </div>
        <div class="host-meta">${h.caps}</div>
        <div class="host-path">${h.path}</div>
      </div>`
      )
      .join("");
    if (useGSAP) {
      gsapLib.fromTo(
        hostsGrid.querySelectorAll(".host-card"),
        { opacity: 0, y: 18, scale: 0.97 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.36,
          stagger: 0.028,
          ease: "power2.out",
          clearProps: "transform,opacity",
        }
      );
    } else {
      requestAnimationFrame(() => {
        hostsGrid.querySelectorAll(".host-card").forEach((el) => el.classList.add("is-visible"));
      });
    }
  }

  hostFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.hostFilter || "all";
      hostFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderHosts(f);
    });
  });
  renderHosts("all");

  // --- OS Setup Tabs ---
  const setupTabBtns = Array.from(document.querySelectorAll("#setupTabs [data-setup]"));
  const setupPanels = Array.from(document.querySelectorAll("[data-setup-panel]"));

  setupTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.setup;
      setupTabBtns.forEach((b) => b.classList.toggle("active", b === btn));
      setupPanels.forEach((p) => {
        const active = p.dataset.setupPanel === target;
        p.classList.toggle("active", active);
        if (active && useGSAP) {
          gsapLib.fromTo(
            p,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity" }
          );
        }
      });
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

  // --- Docs Live Filter & Active TOC ---
  const docsSearch = document.getElementById("docsSearch");
  const docCards = Array.from(document.querySelectorAll("[data-doc-card]"));
  const docNavLinks = Array.from(document.querySelectorAll("#docsNav a"));

  if (docsSearch) {
    docsSearch.addEventListener("input", () => {
      const q = docsSearch.value.trim().toLowerCase();
      docCards.forEach((card) => {
        const match = !q || card.textContent.toLowerCase().includes(q);
        card.style.display = match ? "" : "none";
      });
    });
  }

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

  // --- UI Motion: GSAP + ScrollTrigger Choreography (with CSS/IO fallback) ---
  if (useGSAP) {
    // 1. Hero Master Entrance Timeline
    const heroTl = gsapLib.timeline({ defaults: { ease: "power3.out" } });
    heroTl
      .from(".hero .hero-pill", { opacity: 0, y: 18, duration: 0.5 })
      .from(".hero h1", { opacity: 0, y: 24, duration: 0.65 }, "-=0.32")
      .from(".hero .hero-sub", { opacity: 0, y: 18, duration: 0.55 }, "-=0.38")
      .from(".hero .hero-highlight-chip", { opacity: 0, y: 14, scale: 0.96, duration: 0.45, stagger: 0.08, clearProps: "transform,opacity" }, "-=0.3")
      .from(".hero .hero-cta .btn", { opacity: 0, y: 14, duration: 0.45, stagger: 0.07, clearProps: "transform,opacity" }, "-=0.28")
      .from(".hero .metric-card", { opacity: 0, y: 18, scale: 0.97, duration: 0.5, stagger: 0.07, clearProps: "transform,opacity" }, "-=0.25")
      .from(".hero .browser-frame", { opacity: 0, y: 28, scale: 0.985, duration: 0.72, clearProps: "transform,opacity" }, "-=0.35");

    // 2. ScrollTrigger Scrubbed Parallax on Hero Backdrop & Section Reveals
    if (scrollTriggerPlugin) {
      const heroBackdropImg = document.querySelector(".hero-backdrop img");
      if (heroBackdropImg) {
        gsapLib.to(heroBackdropImg, {
          yPercent: 14,
          scale: 1.07,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero",
            start: "top top",
            end: "bottom top",
            scrub: 0.7,
          },
        });
      }

      // Section headers & showcase frame reveals
      gsapLib.utils.toArray(".section-header, #showcase .browser-frame, .showcase-thumbs").forEach((el) => {
        gsapLib.from(el, {
          opacity: 0,
          y: 26,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true,
          },
        });
      });

      // Staggered Feature Cards, Setup Step Boxes & Doc Cards via ScrollTrigger.batch
      [".feature-card", ".step-box", ".doc-card"].forEach((selector) => {
        const nodes = gsapLib.utils.toArray(selector);
        if (nodes.length === 0) return;
        gsapLib.set(nodes, { opacity: 0, y: 24 });
        scrollTriggerPlugin.batch(nodes, {
          start: "top 88%",
          once: true,
          onEnter: (batch) => {
            gsapLib.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.58,
              stagger: 0.065,
              ease: "power3.out",
              clearProps: "transform,opacity",
            });
          },
        });
      });
    }
  } else if (!prefersReducedMotion) {
    const revealSelectors = [
      ".section-header",
      "#showcase .browser-frame",
      ".showcase-thumbs",
      ".feature-card",
      ".step-box",
      ".doc-card",
    ];
    const revealTargets = Array.from(document.querySelectorAll(revealSelectors.join(",")));

    revealTargets.forEach((el) => {
      el.classList.add("motion-reveal");
      const parent = el.parentElement;
      if (parent && (el.classList.contains("feature-card") || el.classList.contains("step-box"))) {
        const siblings = Array.from(parent.children);
        const idx = siblings.indexOf(el);
        if (idx >= 0) {
          el.style.setProperty("--reveal-delay", `${Math.min(idx * 55, 330)}ms`);
        }
      }
    });

    if ("IntersectionObserver" in window && revealTargets.length > 0) {
      const revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
      );
      revealTargets.forEach((el) => revealObserver.observe(el));
    } else {
      revealTargets.forEach((el) => el.classList.add("is-visible"));
    }

    const heroBackdropImg = document.querySelector(".hero-backdrop img");
    if (heroBackdropImg) {
      let ticking = false;
      const updateParallax = () => {
        ticking = false;
        const y = Math.min(window.scrollY || 0, 700);
        heroBackdropImg.style.setProperty("--hero-parallax", `${(y * 0.14).toFixed(1)}px`);
      };
      window.addEventListener(
        "scroll",
        () => {
          if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateParallax);
          }
        },
        { passive: true }
      );
    }
  }
})();
