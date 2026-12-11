(function () {
  "use strict";

  var galleryEl = document.getElementById("gallery");
  var fallbackEl = document.getElementById("gallery-fallback");
  var lightbox = document.getElementById("lightbox");
  var panel = lightbox.querySelector(".lightbox-panel");
  var countEl = document.getElementById("lightbox-count");
  var collectionEl = document.getElementById("lightbox-collection");
  var imgEl = document.getElementById("lightbox-img");
  var tinyEl = document.getElementById("lightbox-tiny");
  var storyEl = document.getElementById("lightbox-story");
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
  var collections = {};
  var figures = [];
  var openIndex = null;
  var restoreFocus = null;
  var lockedScroll = 0;
  var suppressClick = false;
  var touchStart = null;

  var wideQuery = window.matchMedia("(min-width: 760px)");

  function paragraphs(story) {
    return String(story || "")
      .replace(/\r\n/g, "\n")
      .split(/\n[ \t]*\n/)
      .map(function (part) { return part.trim(); })
      .filter(Boolean);
  }

  function imageSrc(file) {
    return "images/" + encodeURIComponent(file);
  }

  function normalizePhoto(raw) {
    if (!raw || typeof raw.file !== "string" || typeof raw.caption !== "string") return null;
    var file = raw.file.split("/").pop();
    if (!file || file === "." || file === "..") return null;
    var caption = raw.caption.trim();
    if (!caption) return null;
    var alt = typeof raw.alt === "string" && raw.alt.trim() ? raw.alt.trim() : caption;
    var width = Number(raw.width);
    var height = Number(raw.height);
    var collection = typeof raw.collection === "string" ? raw.collection.trim() : "";
    var story = typeof raw.story === "string" ? raw.story : "";
    return {
      file: file,
      caption: caption,
      alt: alt,
      width: width > 0 ? width : 0,
      height: height > 0 ? height : 0,
      collection: collection,
      story: story
    };
  }

  function showFallback() {
    fallbackEl.hidden = false;
  }

  function layout() {
    if (!figures.length) return;
    var cols = wideQuery.matches ? 3 : 2;
    var buckets = [];
    var heights = [];
    var c;
    for (c = 0; c < cols; c++) {
      buckets.push([]);
      heights.push(0);
    }
    figures.forEach(function (figure) {
      var aspect = Number(figure.dataset.aspect);
      if (!aspect || aspect <= 0) aspect = 1;
      var shortest = 0;
      for (c = 1; c < cols; c++) {
        if (heights[c] < heights[shortest] - 0.001) shortest = c;
      }
      buckets[shortest].push(figure);
      heights[shortest] += aspect + 0.12;
    });
    galleryEl.replaceChildren();
    buckets.forEach(function (items) {
      var column = document.createElement("div");
      column.className = "column";
      items.forEach(function (figure) { column.appendChild(figure); });
      galleryEl.appendChild(column);
    });
    galleryEl.classList.add("is-masonry");
  }

  function build() {
    figures = photos.map(function (photo, index) {
      var figure = document.createElement("figure");
      figure.dataset.aspect = photo.width && photo.height
        ? String(photo.height / photo.width)
        : "1";

      var button = document.createElement("button");
      button.type = "button";
      button.className = "photo";
      button.setAttribute("aria-label", "Enlarge: " + photo.caption);

      var img = document.createElement("img");
      img.src = imageSrc(photo.file);
      img.alt = photo.alt;
      img.decoding = "async";
      if (photo.width && photo.height) {
        img.width = photo.width;
        img.height = photo.height;
        img.style.aspectRatio = photo.width + " / " + photo.height;
      } else {
        img.addEventListener("load", function () {
          photo.width = img.naturalWidth;
          photo.height = img.naturalHeight;
          figure.dataset.aspect = String(photo.height / photo.width);
          layout();
        });
      }
      if (index === 0) img.setAttribute("fetchpriority", "high");
      img.loading = index < 6 ? "eager" : "lazy";

      button.appendChild(img);
      button.addEventListener("click", function () { openAt(index); });

      var caption = document.createElement("figcaption");
      caption.textContent = photo.caption;
      figure.appendChild(button);
      figure.appendChild(caption);
      return figure;
    });
  }

  function cycleFor(index) {
    var id = photos[index].collection;
    if (id && Object.prototype.hasOwnProperty.call(collections, id)) {
      var members = [];
      photos.forEach(function (photo, i) {
        if (photo.collection === id) members.push(i);
      });
      if (members.length) return { members: members, id: id };
    }
    var all = photos.map(function (_, i) { return i; });
    return { members: all, id: null };
  }

  function renderStory(caption, parts) {
    storyEl.replaceChildren();
    var cap = document.createElement("p");
    cap.className = "story-caption";
    cap.textContent = caption;
    storyEl.appendChild(cap);
    parts.forEach(function (text) {
      var p = document.createElement("p");
      p.className = "story-text";
      text.split("\n").forEach(function (line, i) {
        if (i) p.appendChild(document.createElement("br"));
        p.appendChild(document.createTextNode(line));
      });
      storyEl.appendChild(p);
    });
  }

  function preloadAround(index) {
    var info = cycleFor(index);
    var pos = info.members.indexOf(index);
    if (pos < 0) return;
    [-1, 1].forEach(function (delta) {
      var next = info.members[(pos + delta + info.members.length) % info.members.length];
      var pre = new Image();
      pre.src = imageSrc(photos[next].file);
    });
  }

  function show(index) {
    openIndex = index;
    var photo = photos[index];
    var info = cycleFor(index);
    var pos = info.members.indexOf(index);
    var parts = paragraphs(photo.story);
    var hasStory = parts.length > 0;

    imgEl.src = imageSrc(photo.file);
    imgEl.alt = photo.alt;
    imgEl.removeAttribute("width");
    imgEl.removeAttribute("height");

    lightbox.classList.toggle("has-story", hasStory);
    lightbox.classList.toggle("is-collection", Boolean(info.id));
    if (hasStory) {
      renderStory(photo.caption, parts);
      storyEl.hidden = false;
      tinyEl.textContent = "";
      bodyEl.tabIndex = 0;
    } else {
      storyEl.hidden = true;
      storyEl.replaceChildren();
      tinyEl.textContent = photo.caption;
      bodyEl.tabIndex = -1;
    }

    if (info.id) {
      countEl.textContent = (pos + 1) + " of " + info.members.length;
      var title = collections[info.id] && collections[info.id].title;
      if (title) {
        collectionEl.hidden = false;
        collectionEl.textContent = title;
      } else {
        collectionEl.hidden = true;
        collectionEl.textContent = "";
      }
    } else {
      countEl.textContent = (index + 1) + " / " + photos.length;
      collectionEl.hidden = true;
      collectionEl.textContent = "";
    }

    panel.setAttribute("aria-label", photo.caption);
    bodyEl.scrollTop = 0;
    preloadAround(index);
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
    lightbox.classList.remove("has-story", "is-collection");
    openIndex = null;
    unlockPage();
    if (restoreFocus && typeof restoreFocus.focus === "function") {
      restoreFocus.focus({ preventScroll: true });
    }
    restoreFocus = null;
  }

  function step(delta) {
    if (openIndex === null) return;
    var info = cycleFor(openIndex);
    var pos = info.members.indexOf(openIndex);
    if (pos < 0) return;
    var next = info.members[(pos + delta + info.members.length) % info.members.length];
    show(next);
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
    if (event.target.closest(".lightbox-top, .lightbox-bottom, .lightbox-story, #lightbox-img")) return;
    close();
  });

  document.addEventListener("keydown", function (event) {
    if (lightbox.hidden) return;
    var reading = lightbox.classList.contains("has-story") && bodyEl.contains(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (!reading && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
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

  if (typeof wideQuery.addEventListener === "function") {
    wideQuery.addEventListener("change", layout);
  } else if (typeof wideQuery.addListener === "function") {
    wideQuery.addListener(layout);
  }

  function init() {
    var url = new URL("data/photos.json", document.baseURI);
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 8000);
    fetch(url, { cache: "no-cache", signal: controller.signal })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not load photographs");
        return res.text();
      })
      .then(function (text) {
        var data = JSON.parse(text.replace(/^\uFEFF/, ""));
        if (!data || !Array.isArray(data.photos)) throw new Error("Could not load photographs");
        collections = data.collections && typeof data.collections === "object" && !Array.isArray(data.collections)
          ? data.collections
          : {};
        photos = data.photos.map(normalizePhoto).filter(Boolean);
        if (!photos.length) throw new Error("Could not load photographs");
        build();
        layout();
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
