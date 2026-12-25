(() => {
  const panel = document.querySelector("#carousel-admin");
  const list = panel.querySelector("ol");
  const status = panel.querySelector("output");
  const save = panel.querySelector("[data-save]");
  const fields = panel.querySelector("fieldset");
  let slides = [];
  const setStatus = message => { status.textContent = message; };
  const read = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  function move(from, to) {
    if (!Number.isInteger(from) || !slides[from] || to < 0 || to >= slides.length) return;
    slides.splice(to, 0, slides.splice(from, 1)[0]);
    render();
  }
  function button(label, handler) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.onclick = handler;
    return element;
  }
  function input(label, type, value, handler) {
    const element = document.createElement("label");
    const field = document.createElement("input");
    field.type = type;
    field.value = value;
    if (type === "number") { field.min = 1; field.max = 60; }
    if (type === "file") field.accept = "image/webp";
    if (type === "text") field.maxLength = 160;
    field.onchange = () => handler(field);
    element.append(label, field);
    return element;
  }
  function render() {
    list.replaceChildren(...slides.map((slide, index) => {
      const row = document.createElement("li");
      row.draggable = true;
      row.ondragstart = event => event.dataTransfer.setData("text/x-carousel", String(index));
      row.ondragover = event => event.preventDefault();
      row.ondrop = event => {
        event.preventDefault();
        event.stopPropagation();
        const source = event.dataTransfer.getData("text/x-carousel");
        if (source !== "") move(Number(source), index);
      };
      const media = document.createElement(slide.type === "video/mp4" ? "video" : "img");
      media.src = "data:" + slide.type + ";base64," + slide.media;
      media.alt = slide.alt;
      media.width = 240;
      if (slide.type === "video/mp4") {
        media.muted = true;
        media.controls = true;
        media.preload = "none";
        if (slide.cover) media.poster = "data:image/webp;base64," + slide.cover;
      }
      const cover = slide.type === "video/mp4"
        ? input(slide.cover ? "Trocar capa WebP" : "Adicionar capa WebP", "file", "", async field => {
            const file = field.files[0];
            if (!file) return;
            if (file.type !== "image/webp" || file.size > 300000) return setStatus("Use uma capa WebP de até 300 KB.");
            fields.disabled = true;
            try { slide.cover = await read(file); render(); }
            catch { setStatus("Não foi possível ler a capa."); }
            finally { fields.disabled = false; }
          }) : "";
      row.append(media,
        input("Descrição da mídia", "text", slide.alt, field => { slide.alt = field.value; }),
        input("Segundos", "number", slide.seconds, field => { slide.seconds = Number(field.value); }),
        cover,
        button("Subir", () => move(index, index - 1)),
        button("Descer", () => move(index, index + 1)),
        button("Remover", () => { slides.splice(index, 1); render(); }));
      return row;
    }));
  }
  async function add(files) {
    if (fields.disabled) return;
    fields.disabled = true;
    let rejected = 0;
    try {
      for (const file of files) {
        const limit = { "image/webp": 300000, "video/mp4": 750000 }[file.type];
        if (!limit || file.size > limit) { rejected++; continue; }
        const slide = { type: file.type, media: await read(file), cover: null, seconds: 5, alt: file.name.slice(0, 160) };
        if (JSON.stringify({ slides: [...slides, slide] }).length > 8 * 1024 * 1024) { rejected++; continue; }
        slides.push(slide);
      }
      setStatus(rejected ? "Alguns arquivos excedem os limites ou têm formato incompatível." : "");
      render();
    } catch { setStatus("Não foi possível ler uma das mídias."); render(); }
    finally { fields.disabled = false; }
  }
  const picker = panel.querySelector("[data-files]");
  const drop = panel.querySelector("[data-drop]");
  picker.onchange = () => { add(Array.from(picker.files)); picker.value = ""; };
  drop.ondragover = event => event.preventDefault();
  drop.ondrop = event => { event.preventDefault(); add(event.dataTransfer.files); };
  save.onclick = async () => {
    if (slides.some(slide => !slide.alt.trim() || !Number.isInteger(slide.seconds) ||
      slide.seconds < 1 || slide.seconds > 60 || (slide.type === "video/mp4" && !slide.cover))) {
      return setStatus("Confira a descrição, a duração de 1 a 60 segundos e a capa de todos os vídeos.");
    }
    fields.disabled = true;
    try {
      const response = await fetch("/admin/api/carousel", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slides })
      });
      if (!response.ok) throw Error(String(response.status));
      setStatus("Carrossel publicado no portal.");
    } catch { setStatus("Não foi possível publicar. Confira os formatos e o tamanho total das mídias."); }
    finally { fields.disabled = false; }
  };
  fetch("/admin/api/carousel").then(async response => {
    if (!response.ok) throw Error();
    slides = (await response.json()).slides;
    render();
    fields.disabled = false;
  }).catch(() => setStatus("Não foi possível carregar o carrossel."));
})();