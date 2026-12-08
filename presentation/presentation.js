(function () {
  const workspace = new URLSearchParams(location.search).get("workspace");
  let slides;
  try { slides = window.presentationSlidesFor(workspace); }
  catch (error) {
    document.body.textContent = error.message;
    return;
  }
  const $ = (id) => document.getElementById(id);
  const picker = $("slide-picker"), previous = $("previous"), next = $("next"), image = $("screenshot");
  let current = 0;
  for (const [i, slide] of slides.entries()) {
    const option = document.createElement("option");
    option.value = i;
    option.textContent = `${i + 1}. ${slide.section} - ${slide.title}`;
    picker.appendChild(option);
  }
  function render() {
    const number = Number(location.hash.slice(1));
    current = Number.isInteger(number) && number >= 1 && number <= slides.length ? number - 1 : 0;
    const slide = slides[current];
    document.body.dataset.section = slide.theme;
    $("section").textContent = slide.section;
    $("title").textContent = slide.title;
    $("info-title").textContent = slide.title;
    $("description").textContent = slide.description;
    $("boundary").textContent = slide.boundary;
    $("boundary").hidden = !slide.boundary;
    $("progress").textContent = `${current + 1} / ${slides.length}`;
    picker.value = String(current);
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    $("image-error").hidden = true;
    const imageUrl = slide.image + "?v=workspace-2";
    image.src = imageUrl;
    image.alt = `${slide.section}: ${slide.title}`;
    $("full-image").href = imageUrl;
    $("full-image").scrollTop = 0;
    document.title = `${slide.title} - Rabbit Club Hub walkthrough`;
    window.scrollTo(0, 0);
  }
  function go(index) {
    if (index >= 0 && index < slides.length) location.hash = String(index + 1);
  }
  previous.addEventListener("click", () => go(current - 1));
  next.addEventListener("click", () => go(current + 1));
  picker.addEventListener("change", () => go(Number(picker.value)));
  $("info").addEventListener("click", () => $("info-dialog").showModal());
  image.addEventListener("error", () => { $("image-error").hidden = false; });
  document.addEventListener("keydown", (event) => {
    if ($("info-dialog").open || event.target.closest("select,input,textarea") || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      go(current + (event.key === "ArrowRight" ? 1 : -1));
    }
    if (event.key === "Home") { event.preventDefault(); go(0); }
    if (event.key === "End") { event.preventDefault(); go(slides.length - 1); }
  });
  const fullscreen = $("fullscreen");
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      $("image-error").textContent = "Fullscreen is unavailable: " + error.message;
      $("image-error").hidden = false;
    }
  });
  document.addEventListener("fullscreenchange", () => { fullscreen.textContent = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen"; });
  window.addEventListener("hashchange", render);
  render();
})();
