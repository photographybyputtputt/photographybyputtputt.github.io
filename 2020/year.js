(function () {
  "use strict";

  var galleryEl = document.getElementById("gallery");
  var fallbackEl = document.getElementById("gallery-fallback");
  var lightbox = document.getElementById("lightbox");
  var panel = lightbox.querySelector(".lightbox-panel");
  var countEl = document.getElementById("lightbox-count");
  var imgEl = document.getElementById("lightbox-img");
  var tinyEl = document.getElementById("lightbox-tiny");
  var bodyEl = document.getElementById("lightbox-body");
  var closeBtn = document.getElementById("lightbox-close");
  var prevBtn = document.getElementById("lightbox-prev");
  var nextBtn = document.getElementById("lightbox-next");
  var inertRoots = [
    document.querySelector("header"),
    document.querySelector("main"),
    document.querySelector("footer")
  ];

  var photos = [];
  var openIndex = null;
  var restoreFocus = null;
  var lockedScroll = 0;
  var suppressClick = false;
  var touchStart = null;
  var photoBase = new URL("../photos/2020/", document.baseURI);

  function photoURL(rel) {
    var safe = String(rel || "").split("/").filter(function (part) {
      return part && part !== "." && part !== "..";
    }).map(encodeURIComponent).join("/");
    return new URL(safe, photoBase).href;
  }

  function normalize(raw) {
    if (!raw || typeof raw.file !== "string" || typeof raw.thumb !== "string") return null;
    if (typeof raw.title !== "string" || !raw.title.trim()) return null;
    var title = raw.title.trim();
    var alt = typeof raw.alt === "string" && raw.alt.trim() ? raw.alt.trim() : title;
    var width = Number(raw.thumbWidth) || Number(raw.width) || 0;
    var height = Number(raw.thumbHeight) || Number(raw.height) || 0;
    return {
      file: raw.file,
      thumb: raw.thumb,
      date: typeof raw.date === "string" ? raw.date : "",
      title: title,
      alt: alt,
      thumbWidth: width,
      thumbHeight: height
    };
  }

  function showFallback() {
    fallbackEl.hidden = false;
  }

  function build() {
    photos.forEach(function (photo, index) {
      var figure = document.createElement("figure");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "photo";
      button.setAttribute("aria-label", "Enlarge: " + photo.title);

      var img = document.createElement("img");
      img.src = photoURL(photo.thumb);
      img.alt = photo.alt;
      img.decoding = "async";
      if (photo.thumbWidth && photo.thumbHeight) {
        img.width = photo.thumbWidth;
        img.height = photo.thumbHeight;
        img.style.aspectRatio = photo.thumbWidth + " / " + photo.thumbHeight;
      }
      if (index === 0) img.setAttribute("fetchpriority", "high");
      img.loading = index < 6 ? "eager" : "lazy";

      button.appendChild(img);
      button.addEventListener("click", function () { openAt(index); });

      var caption = document.createElement("figcaption");
      caption.textContent = photo.title;
      figure.appendChild(button);
      figure.appendChild(caption);
      galleryEl.appendChild(figure);
    });
  }

  function show(index) {
    openIndex = index;
    var photo = photos[index];
    imgEl.src = photoURL(photo.file);
    imgEl.alt = photo.alt;
    tinyEl.textContent = photo.title;
    countEl.textContent = (index + 1) + " / " + photos.length;
    panel.setAttribute("aria-label", photo.title);
    var neighbors = [index - 1, index + 1];
    neighbors.forEach(function (n) {
      var wrapped = (n + photos.length) % photos.length;
      var pre = new Image();
      pre.src = photoURL(photos[wrapped].file);
    });
  }

  function lockPage() {
    lockedScroll = window.scrollY || window.pageYOffset || 0;
    document.body.style.top = "-" + lockedScroll + "px";
    document.body.classList.add("is-locked");
    inertRoots.forEach(function (el) {
      if (el) el.inert = true;
    });
  }

  function unlockPage() {
    document.body.classList.remove("is-locked");
    document.body.style.top = "";
    inertRoots.forEach(function (el) {
      if (el) el.inert = false;
    });
    window.scrollTo(0, lockedScroll);
  }

  function openAt(index) {
    var already = !lightbox.hidden;
    if (!already) {
      restoreFocus = document.activeElement;
      lightbox.hidden = false;
      lockPage();
    }
    show(index);
    if (!already) closeBtn.focus();
  }

  function close() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    openIndex = null;
    unlockPage();
    if (restoreFocus && typeof restoreFocus.focus === "function") {
      restoreFocus.focus({ preventScroll: true });
    }
    restoreFocus = null;
  }

  function step(delta) {
    if (openIndex === null) return;
    show((openIndex + delta + photos.length) % photos.length);
  }

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", function () { step(-1); });
  nextBtn.addEventListener("click", function () { step(1); });

  lightbox.addEventListener("click", function (event) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (event.target.closest("button")) return;
    if (event.target.closest(".lightbox-top, .lightbox-bottom, #lightbox-img")) return;
    close();
  });

  document.addEventListener("keydown", function (event) {
    if (lightbox.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  lightbox.addEventListener("touchstart", function (event) {
    if (event.touches.length !== 1) {
      touchStart = null;
      return;
    }
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });

  lightbox.addEventListener("touchmove", function (event) {
    if (!touchStart || event.touches.length !== 1) return;
    var dx = event.touches[0].clientX - touchStart.x;
    var dy = event.touches[0].clientY - touchStart.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12) event.preventDefault();
  }, { passive: false });

  lightbox.addEventListener("touchend", function (event) {
    if (!touchStart || !event.changedTouches.length) return;
    var touch = event.changedTouches[0];
    var dx = touch.clientX - touchStart.x;
    var dy = touch.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    suppressClick = true;
    step(dx < 0 ? 1 : -1);
  }, { passive: true });

  function init() {
    var url = new URL("../photos/2020/photos.json", document.baseURI);
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 8000);
    fetch(url, { cache: "no-cache", signal: controller.signal })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not load photographs");
        return res.text();
      })
      .then(function (text) {
        var data = JSON.parse(text.replace(/^\uFEFF/, ""));
        if (!Array.isArray(data)) throw new Error("Could not load photographs");
        photos = data.map(normalize).filter(Boolean);
        photos.sort(function (a, b) {
          if (a.date === b.date) return 0;
          return a.date < b.date ? -1 : 1;
        });
        if (!photos.length) throw new Error("Could not load photographs");
        build();
      })
      .catch(function () {
        showFallback();
      })
      .finally(function () {
        window.clearTimeout(timer);
      });
  }

  init();
})();
