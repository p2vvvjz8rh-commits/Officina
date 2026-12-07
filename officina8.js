"use strict";

const artifactTypes = {
  table: ["Tabella", ["Voce", "Valore", "Note"], []],
  checklist: ["Checklist", ["Attività", "Note"], ["Da fare", "Completata"]],
  diagram: ["Diagramma", ["Da", "A", "Azione"], []],
  progress: ["Avanzamento", ["Obiettivo", "Completato (%)"], []],
  card: ["Scheda", ["Campo", "Contenuto"], []],
  board: ["Bacheca", ["Attività", "Note"], ["Da fare", "In corso", "Conclusa"]]
};

function searchProject(project, query) {
  const values = [project.name, project.category, project.notes, project.tasks, project.links,
    project.meta, project.materials, project.journal, project.work, project.artifacts, project.labels];
  const normalize = value => String(value).normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("it");
  const index = normalize(JSON.stringify(values));
  return normalize(query).trim().split(/\s+/).every(word => index.includes(word));
}

function exportJson(filename, payload) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"}));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function artifactPreview(artifact, box) {
  box.replaceChildren();
  const [, fields, states] = artifactTypes[artifact.type];
  if (artifact.type === "table") {
    const table = el("table", "");
    const header = table.createTHead().insertRow();
    fields.forEach(field => header.append(el("th", field)));
    const body = table.createTBody();
    for (const row of artifact.rows) {
      const tr = body.insertRow();
      fields.forEach((_, i) => tr.insertCell().textContent = row.values[i] || "");
    }
    box.append(table);
    return;
  }
  if (artifact.type === "board") {
    box.classList.add("artifact-board");
    for (const state of states) {
      const lane = el("section", "");
      lane.append(el("h5", state));
      for (const row of artifact.rows.filter(item => item.state === state)) {
        lane.append(el("p", row.values.filter(Boolean).join(" · ")));
      }
      box.append(lane);
    }
    return;
  }
  if (artifact.type === "diagram" && artifact.rows.length) {
    drawProcess(artifact.rows, box);
    return;
  }
  for (const row of artifact.rows) {
    const line = el("div", "");
    if (artifact.type === "progress") {
      const percent = Math.max(0, Math.min(100, Number(row.values[1]) || 0));
      const bar = el("progress", "");
      bar.max = 100;
      bar.value = percent;
      bar.setAttribute("aria-label", row.values[0] || "Avanzamento");
      line.append(el("span", (row.values[0] || "Obiettivo") + " · " + percent + "%"), bar);
    } else if (artifact.type === "checklist") {
      const label = el("label", "");
      const check = el("input", "");
      check.type = "checkbox";
      check.checked = row.state === "Completata";
      check.onchange = () => {
        row.state = check.checked ? "Completata" : "Da fare";
        save();
        renderArtifacts();
      };
      label.append(check, document.createTextNode(row.values.filter(Boolean).join(" · ") || "Attività"));
      line.append(label);
    } else {
      line.append(el("strong", row.values[0] || "Campo"), el("p", row.values[1] || ""));
    }
    box.append(line);
  }
}

function drawProcess(rows, box) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 640 " + rows.length * 52);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", rows.map(r => r.values.join(" → ")).join(". "));
  function label(x, y, value, anchor) {
    const node = document.createElementNS(svg.namespaceURI, "text");
    node.setAttribute("x", x);
    node.setAttribute("y", y);
    node.setAttribute("text-anchor", anchor);
    node.textContent = value.length > 23 ? value.slice(0, 22) + "…" : value;
    svg.append(node);
  }
  rows.forEach(({values}, i) => {
    const y = i * 52 + 31;
    const edge = document.createElementNS(svg.namespaceURI, "path");
    edge.setAttribute("d", `M220 ${y-4}H420m-8 -6 8 6 -8 6`);
    svg.append(edge);
    label(205, y, values[0] || "", "end");
    label(435, y, values[1] || "", "start");
    label(320, y-12, values[2] || "", "middle");
  });
  box.append(svg);
}

function renderArtifacts() {
  const box = $("artifactsList");
  box.replaceChildren();
  const project = active;
  if (!project) return;
  for (const item of project.artifacts || []) {
    if (!item || !Object.hasOwn(artifactTypes, item.type) || !Array.isArray(item.rows)) continue;
    const [label, fields, states] = artifactTypes[item.type];
    const section = el("article", "");
    section.className = "work-entry artifact";
    const title = el("h4", item.title || label);
    const preview = el("div", "");
    preview.className = "artifact-preview";
    artifactPreview(item, preview);
    const editor = el("details", "");
    editor.append(el("summary", "Modifica " + (item.title || label)));
    editor.append(workInput("Titolo", item.title, value => {
      item.title = value;
      title.textContent = value || label;
      save();
    }));
    for (const [index, row] of item.rows.entries()) {
      const group = el("fieldset", "");
      group.append(el("legend", "Riga " + (index + 1)));
      fields.forEach((field, i) => group.append(workInput(field, row.values[i] || "", value => {
        row.values[i] = value;
        save();
        artifactPreview(item, preview);
      })));
      if (states.length) {
        const state = workSelect({states}, row.state);
        state.setAttribute("aria-label", "Stato");
        state.onchange = () => {
          row.state = state.value;
          save();
          artifactPreview(item, preview);
        };
        group.append(state);
      }
      group.append(btn("Rimuovi riga", () => {
        if (!confirm("Rimuovere questa riga?")) return;
        item.rows.splice(index, 1);
        save();
        renderArtifacts();
      }));
      editor.append(group);
    }
    editor.append(btn("Aggiungi riga", () => {
      item.rows.push({values:fields.map(() => ""), state:states[0] || ""});
      save();
      renderArtifacts();
      const current = [...box.querySelectorAll("article")].find(node => node.dataset.artifactId === item.id);
      if (current) {
        current.querySelector("details").open = true;
        current.querySelector("fieldset:last-of-type input")?.focus();
      }
    }), btn("Esporta JSON", () => exportJson("officina-artefatto.json", item)), btn("Rimuovi artefatto", () => {
      if (!confirm("Rimuovere questo artefatto?")) return;
      project.artifacts = project.artifacts.filter(a => a !== item);
      save();
      renderArtifacts();
    }));
    section.dataset.artifactId = item.id;
    section.append(title, preview, editor);
    box.append(section);
  }
}

function renderProjectConnections() {
  const p = active;
  const box = $("projectConnections");
  box.replaceChildren();
  box.append(workInput("Etichette separate da virgola", (p.labels || []).join(", "), value => {
    p.labels = [...new Set(value.split(",").map(label => label.trim()).filter(Boolean))];
    save();
  }));
  const resume = el("input", "");
  resume.type = "checkbox";
  resume.checked = !!p.resume;
  resume.onchange = () => {p.resume = resume.checked; save()};
  const label = el("label", "");
  label.append(resume, document.createTextNode(" Da riprendere"));
  box.append(label);
  const related = new Set(p.related || []);
  for (const other of data.filter(x => x.id !== p.id && !x.archived && related.has(x.id))) {
    const row = el("div", "");
    row.append(btn(other.name, () => openProject(other.id)), btn("Scollega", () => {
      p.related = p.related.filter(id => id !== other.id);
      save();
      renderProjectConnections();
    }));
    box.append(row);
  }
  const options = data.filter(x => x.id !== p.id && !x.archived && !related.has(x.id));
  if (options.length) {
    const select = el("select", "");
    select.setAttribute("aria-label", "Progetto da collegare");
    select.append(...options.map(x => new Option(x.name, x.id)));
    box.append(select, btn("Collega progetto", () => {
      p.related = [...related, select.value];
      save();
      renderProjectConnections();
    }));
  }
}

function renderRecentProjects() {
  const box = $("recentProjects");
  box.replaceChildren();
  const projects = data.filter(p => !p.archived && p.updatedAt)
    .sort((a,b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 8);
  for (const project of projects) {
    const row = el("div", "");
    row.append(btn(project.name, () => openProject(project.id)),
      el("small", new Date(project.updatedAt).toLocaleString("it-IT")));
    box.append(row);
  }
  if (!projects.length) box.append(el("p", "Nessuna attività recente."));
}

function renderThesisOutline(items) {
  const box = $("thesisOutline");
  box.replaceChildren();
  const chapters = items.filter(x => x.type === "chapter" || x.type === "paragraph");
  const complete = chapters.filter(x => x.state === "Completato").length;
  box.append(el("p", complete + " sezioni completate su " + chapters.length));
  const tree = el("ol", "");
  for (const chapter of chapters.filter(x => x.type === "chapter")) {
    const item = el("li", chapter.values[0] + " · " + chapter.state);
    const children = el("ol", "");
    for (const child of chapters.filter(x => x.parent === chapter.id)) {
      children.append(el("li", child.values[0] + " · " + child.state));
    }
    if (children.children.length) item.append(children);
    tree.append(item);
  }
  for (const chapter of chapters.filter(x => x.type === "paragraph" &&
    !chapters.some(parent => parent.type === "chapter" && parent.id === x.parent))) {
    tree.append(el("li", chapter.values[0] + " · " + chapter.state));
  }
  box.append(tree, btn("Esporta laboratorio tesi", () => exportJson("officina-tesi.json", {
    format:"officina-thesis-v1", project:active.name, entries:cleanWork(active.work)
  })));
}

function workRelations(entry, details, items) {
  const type = {paragraph:"chapter", draft:"chapter", correction:"draft", claim:"source"}[entry.type];
  if (!type) return;
  const multiple = entry.type === "claim";
  const candidates = items.filter(x => x.type === type || (entry.type === "draft" && x.type === "paragraph"));
  const label = el("label", multiple ? "Fonti collegate" : WORK_TYPES[type].label + " di riferimento");
  const select = el("select", "");
  select.multiple = multiple;
  if (!multiple) select.append(new Option("Scegli una voce", ""));
  for (const x of candidates) {
    const option = new Option(x.values[0] + (x.archived ? " (archiviata)" : ""), x.id);
    option.selected = multiple ? entry.sources?.includes(x.id) : entry.parent === x.id;
    select.append(option);
  }
  select.onchange = () => {
    if (multiple) entry.sources = Array.from(select.selectedOptions, option => option.value);
    else entry.parent = select.value;
    save();
    if (entry.type === "paragraph") renderThesisOutline(items.filter(x => !x.archived));
  };
  label.append(select);
  details.append(label);
}

function setupOfficina8() {
  const picker = $("artifactType");
  for (const [type, [label]] of Object.entries(artifactTypes)) picker.append(new Option(label,type));
  $("artifactAdd").onclick = () => {
    const title = $("artifactTitle").value.trim();
    if (!active || !title) return;
    active.artifacts ||= [];
    active.artifacts.push({id:uid(), type:picker.value, title, rows:[]});
    $("artifactTitle").value = "";
    save();
    renderArtifacts();
  };
  $("recentDetails").ontoggle = () => {if ($("recentDetails").open) renderRecentProjects()};
  $("remove").onclick = () => alert("Il progetto rimane in Archivio. Puoi riaprirlo dalla vista Archiviati.");
  $("remove").disabled = true;
  $("remove").title = "Conservazione in archivio";
}

function strings8(value) {
  return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
}

function cleanArtifacts(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(item => item && Object.hasOwn(artifactTypes,item.type)).map(item => {
    const [,fields,states] = artifactTypes[item.type];
    const rows = Array.isArray(item.rows) ? item.rows.filter(row => row && Array.isArray(row.values)) : [];
    return {
      id:String(item.id || uid()), type:item.type, title:String(item.title || ""),
      rows:rows.map(row => ({
        values:fields.map((_,i) => String(row.values[i] ?? "")),
        state:states.includes(row.state) ? row.state : states[0] || ""
      }))
    };
  });
}

function cardProgress(project, done) {
  let status = project.category || "Progetto";
  if (project.tasks.length) status = done === project.tasks.length ? "Completato" : done + " / " + project.tasks.length + " attività";
  if (project.resume) status = "Da riprendere";
  if (project.archived) status = "Archiviato";
  const label = el("small", status);
  label.className = "card-progress";
  return label;
}

async function loadRecovery() {
  const box = $("recoveryList");
  box.replaceChildren();
  const projectId = active?.id;
  const account = user?.id;
  if (!projectId || !account || !ready || !navigator.onLine) {
    box.append(el("p", "Accedi al cloud per consultare le copie automatiche."));
    return;
  }
  $("loadRecovery").disabled = true;
  try {
    const {data: rows,error} = await client.from("officina_recovery")
      .select("id,created_at,kind").order("id",{ascending:false}).limit(150);
    if (error) throw error;
    if (user?.id !== account || active?.id !== projectId) return;
    for (const row of rows) {
      const type = {change:"Prima di una modifica",daily:"Copia giornaliera",baseline:"Prima della migrazione"}[row.kind];
      box.append(btn(new Date(row.created_at).toLocaleString("it-IT") + " · " + type,
        () => restoreRecovery(row.id, account, projectId, box)));
    }
    if (!rows.length) box.append(el("p","Nessuna copia disponibile."));
  } catch {
    box.append(el("p","Copie automatiche non disponibili."));
  } finally {
    $("loadRecovery").disabled = false;
  }
}

async function restoreRecovery(snapshotId, account, projectId, box) {
  const state = el("p", "Verifica dell’integrità…");
  box.prepend(state);
  if (user?.id !== account || active?.id !== projectId || busy || dirty || conflict || offlineRecovery) {
    state.textContent = "Completa la sincronizzazione e riprova.";
    return;
  }
  const startingRevision = revision;
  try {
    const {data: projects,error} = await client.rpc("officina_recovery_read",{snapshot_id:snapshotId});
    if (error || !Array.isArray(projects)) throw Error("Copia non disponibile o con integrità non verificata.");
    const saved = projects.find(p => p.id === projectId);
    if (!saved) throw Error("Il progetto non era presente in questa copia.");
    if (startingRevision !== revision || user?.id !== account || active?.id !== projectId || busy || dirty || conflict) {
      throw Error("I dati sono cambiati. Riprova.");
    }
    if (!confirm("Ripristinare “" + active.name + "”? Lo stato di archiviazione e gli allegati saranno conservati.")) {
      state.remove();
      return;
    }
    const archived = active.archived;
    const history = active.history;
    Object.assign(active, projectCopy(saved), {id:projectId,archived,history});
    save();
    await push();
    if (active?.id === projectId) {
      openProject(projectId);
      setTab("History");
    }
    state.textContent = dirty ? "Versione recuperata in locale. Verifica la sincronizzazione." : "Versione recuperata.";
    box.prepend(state);
  } catch (error) {
    state.textContent = error.message || "Recupero non riuscito.";
  }
}

function copyImportProjects(projects, mapping = new Map()) {
  const copies = projects.map(project => {
    const id = uid();
    mapping.set(project.id,id);
    return {...projectCopy(project),id,history:cleanHistory(project.history)};
  });
  const existing = new Set(data.map(project => project.id));
  const resolve = list => list.map(id => mapping.get(id) || (existing.has(id) ? id : null)).filter(Boolean);
  for (const project of copies) {
    project.related = resolve(project.related);
    for (const version of project.history) version.project.related = resolve(version.project.related);
  }
  return copies;
}
