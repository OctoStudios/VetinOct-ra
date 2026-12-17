import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/three/addons/libs/meshopt_decoder.module.js";

(function () {
  "use strict";

  const viewer = document.getElementById("anatomy-viewer");
  const panelTitle = document.getElementById("panel-title");
  const panelContent = document.getElementById("panel-content");
  const structureSelect = document.getElementById("three-d-structure-select");

  const systemModels = {
    skeletal: {
      label: "Esqueleto",
      url: "./assets/3d/skeletal.glb"
    },
    muscular: {
      label: "Muscular",
      url: "./assets/3d/muscular.glb"
    },
    visceral: {
      label: "Órgãos",
      url: "./assets/3d/visceral.glb"
    },
    integumentary: {
      label: "Pele",
      url: "./assets/3d/integumentary.glb"
    }
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let activeModel = null;
  let selectedMesh = null;
  let host = null;
  let resizeObserver = null;
  let frameId = null;
  let activeSystem = "skeletal";
  let renderRequest = 0;
  let pointerStart = null;

  const originalMaterials = new WeakMap();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function hasWebGL() {
    try {
      const canvas = document.createElement("canvas");
      return Boolean(
        window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
      );
    } catch (_error) {
      return false;
    }
  }

  function displayMeshName(mesh) {
    const rawName = mesh.name || mesh.userData.name || "Estrutura não identificada";
    return rawName
      .replace(/^cow_[^_]+_/i, "")
      .replace(/_/g, " ")
      .replace(/-/g, " ")
      .replace(/\b([LR])\b/g, function (_match, side) {
        return side === "L" ? "esquerdo" : "direito";
      })
      .replace(/\s+/g, " ")
      .trim();
  }

  function createFallbackPanel(message) {
    panelTitle.textContent = "Visualização 3D indisponível";
    panelContent.innerHTML =
      "<dl>" +
      "<dt>Fallback</dt>" +
      "<dd>" +
      escapeHtml(message) +
      "</dd>" +
      "<dt>Alternativa</dt>" +
      "<dd>Verifique a disponibilidade do WebGL e tente recarregar a página.</dd>" +
      "</dl>";
  }

  function showLoadError(message) {
    const existing = host && host.querySelector(".three-d-error");
    if (existing) {
      existing.textContent = message;
      return;
    }

    const error = document.createElement("p");
    error.className = "three-d-error";
    error.setAttribute("role", "alert");
    error.textContent = message;
    if (host) {
      host.appendChild(error);
    }
    createFallbackPanel(message);
  }

  function initializeRenderer() {
    if (renderer) {
      return true;
    }

    if (!hasWebGL()) {
      showLoadError("WebGL não está disponível neste navegador ou dispositivo.");
      return false;
    }

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x82b4c8, 2.2));

      const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
      keyLight.position.set(5, 8, 7);
      scene.add(keyLight);

      camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
      camera.position.set(4.2, 2.2, 5.8);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1;
      controls.maxDistance = 12;

      renderer.domElement.setAttribute(
        "aria-label",
        "Modelo 3D bovino; use o seletor de estrutura para selecionar por teclado"
      );
      renderer.domElement.setAttribute("tabindex", "0");
      renderer.domElement.addEventListener("pointerdown", function (event) {
        pointerStart = { x: event.clientX, y: event.clientY };
      });
      renderer.domElement.addEventListener("pointerup", function (event) {
        if (!pointerStart) {
          return;
        }
        const distance =
          Math.abs(event.clientX - pointerStart.x) +
          Math.abs(event.clientY - pointerStart.y);
        pointerStart = null;
        if (distance < 5) {
          selectAtPointer(event);
        }
      });
      renderer.domElement.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          clearSelection();
        }
      });

      return true;
    } catch (_error) {
      showLoadError("Não foi possível iniciar o renderizador 3D.");
      return false;
    }
  }

  function resizeRenderer() {
    if (!host || !renderer || !camera) {
      return;
    }
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function fitCamera(object) {
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z);
    const distance = Math.max(maxDimension * 2.2, 2.5);

    controls.target.copy(center);
    camera.position.set(
      center.x + distance * 0.72,
      center.y + distance * 0.38,
      center.z + distance * 0.96
    );
    camera.near = Math.max(distance / 100, 0.01);
    camera.far = Math.max(distance * 20, 100);
    camera.updateProjectionMatrix();
    controls.update();
  }

  function restoreSelectedMesh() {
    if (!selectedMesh) {
      return;
    }

    const original = originalMaterials.get(selectedMesh);
    if (original) {
      selectedMesh.material = original;
    }
    selectedMesh = null;
  }

  function clearSelection() {
    restoreSelectedMesh();
    if (structureSelect) {
      structureSelect.value = "";
    }
    panelTitle.textContent = "Nenhuma estrutura selecionada";
    panelContent.innerHTML =
      "<p>Selecione uma estrutura pelo modelo ou pelo campo acessível.</p>";
  }

  function highlightMesh(mesh) {
    restoreSelectedMesh();
    if (!mesh) {
      return;
    }

    if (!originalMaterials.has(mesh)) {
      originalMaterials.set(mesh, mesh.material);
    }

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    mesh.material = materials.map(function (material) {
      const highlighted = material.clone();
      if ("emissive" in highlighted) {
        highlighted.emissive = new THREE.Color(0xffd66b);
        highlighted.emissiveIntensity = 0.32;
      }
      return highlighted;
    });
    if (!Array.isArray(mesh.material) || mesh.material.length === 1) {
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material[0]
        : mesh.material;
    }
    selectedMesh = mesh;
  }

  function selectMesh(mesh) {
    if (!mesh) {
      clearSelection();
      return;
    }

    highlightMesh(mesh);
    const name = displayMeshName(mesh);
    const sourceName = mesh.name || name;

    panelTitle.textContent = name;
    panelContent.innerHTML =
      "<dl>" +
      "<dt>Identificador visual do Vet Atlas</dt>" +
      "<dd>" +
      escapeHtml(sourceName) +
      "</dd>" +
      "<dt>Sistema 3D</dt>" +
      "<dd>" +
      escapeHtml(systemModels[activeSystem].label) +
      "</dd>" +
      "<dt>Fonte</dt>" +
      "<dd><a class=\"source-link\" href=\"https://vet-atlas.ketbome.com/cow/" +
      activeSystem +
      "/\" target=\"_blank\" rel=\"noreferrer\">Vet Atlas / Ketbome</a></dd>" +
      "<dt>Status científico</dt>" +
      "<dd>Aguardando revisão veterinária. Nomes derivados do modelo não substituem nomenclatura NAV aprovada.</dd>" +
      "</dl>";

    if (structureSelect) {
      structureSelect.value = mesh.name || "";
    }
  }

  function selectAtPointer(event) {
    if (!renderer || !camera || !activeModel) {
      return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const intersections = raycaster.intersectObject(activeModel, true);
    const mesh = intersections.find(function (item) {
      return item.object.isMesh;
    });
    selectMesh(mesh ? mesh.object : null);
  }

  function populateStructureSelect(model) {
    if (!structureSelect) {
      return;
    }

    structureSelect.innerHTML = '<option value="">Selecione uma estrutura</option>';
    const meshNames = [];

    model.traverse(function (object) {
      if (object.isMesh && object.name) {
        meshNames.push({
          name: object.name,
          label: displayMeshName(object)
        });
      }
    });

    meshNames
      .sort(function (a, b) {
        return a.label.localeCompare(b.label, "pt-BR");
      })
      .forEach(function (item) {
        const option = document.createElement("option");
        option.value = item.name;
        option.textContent = item.label;
        structureSelect.appendChild(option);
      });

    structureSelect.onchange = function () {
      if (!structureSelect.value) {
        clearSelection();
        return;
      }

      let found = null;
      model.traverse(function (object) {
        if (!found && object.isMesh && object.name === structureSelect.value) {
          found = object;
        }
      });
      selectMesh(found);
    };
  }

  function removeLoadingIndicator() {
    if (!host) {
      return;
    }
    const loading = host.querySelector(".three-d-loading");
    if (loading) {
      loading.remove();
    }
  }

  function animate() {
    if (!renderer || !scene || !camera) {
      return;
    }
    frameId = window.requestAnimationFrame(animate);
    if (controls) {
      controls.update();
    }
    renderer.render(scene, camera);
  }

  function disposeModel() {
    if (!activeModel) {
      return;
    }
    scene.remove(activeModel);
    activeModel.traverse(function (object) {
      if (object.geometry) {
        object.geometry.dispose();
      }
      if (object.material) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach(function (material) {
          material.dispose();
        });
      }
    });
    activeModel = null;
  }

  async function renderSystem(system) {
    const model = systemModels[system];
    if (!model) {
      showLoadError("Sistema 3D não reconhecido.");
      return;
    }

    activeSystem = system;

    if (!host) {
      mount();
    }

    if (!initializeRenderer()) {
      return;
    }

    const loading = host.querySelector(".three-d-loading");
    if (loading) {
      loading.textContent = "Carregando " + model.label.toLowerCase() + "...";
    }

    const requestId = ++renderRequest;
    clearSelection();
    disposeModel();

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let timeoutId = null;
    try {
      const timeoutMessage = new Error("Tempo limite ao carregar o modelo 3D.");
      const timeoutPromise = new Promise(function (_resolve, reject) {
        timeoutId = window.setTimeout(function () {
          reject(timeoutMessage);
        }, 30000);
      });

      const gltf = await Promise.race([
        loader.loadAsync(model.url),
        timeoutPromise
      ]);
      window.clearTimeout(timeoutId);
      if (requestId !== renderRequest) {
        return;
      }

      activeModel = gltf.scene;
      scene.add(activeModel);

      activeModel.traverse(function (object) {
        if (object.isMesh) {
          object.castShadow = false;
          object.receiveShadow = false;
        }
      });

      fitCamera(activeModel);
      populateStructureSelect(activeModel);
      resizeRenderer();
      removeLoadingIndicator();

      panelTitle.textContent = "Sistema 3D — " + model.label;
      panelContent.innerHTML =
        "<dl>" +
        "<dt>Fonte visual</dt>" +
        "<dd><a class=\"source-link\" href=\"https://vet-atlas.ketbome.com/cow/" +
        system +
        "/\" target=\"_blank\" rel=\"noreferrer\">Vet Atlas / Ketbome</a></dd>" +
        "<dt>Status</dt>" +
        "<dd>Modelo bovino ilustrativo ou em revisão; não confirmado como Jersey.</dd>" +
        "<dt>Uso</dt>" +
        "<dd>Use o mouse para girar e dar zoom. Use o seletor para selecionar uma estrutura por teclado.</dd>" +
        "</dl>";
    } catch (error) {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
      console.error("Falha ao carregar modelo 3D:", model.url, error);
      removeLoadingIndicator();
      showLoadError(
        "Não foi possível carregar o modelo " +
        model.label.toLowerCase() +
        ". Verifique a conexão e a disponibilidade do arquivo do modelo 3D."
      );
    }
  }

  function mount() {
    if (host) {
      viewer.innerHTML = "";
      viewer.appendChild(host);
      resizeRenderer();
      return;
    }

    host = document.createElement("div");
    host.className = "three-d-canvas-host";
    host.innerHTML =
      '<p class="three-d-loading" role="status">Preparando visualização 3D...</p>' +
      '<div class="three-d-toolbar">' +
      '<button class="three-d-tool-button" type="button" data-three-action="reset">Resetar câmera</button>' +
      '<button class="three-d-tool-button" type="button" data-three-action="clear">Limpar seleção</button>' +
      "</div>";

    viewer.innerHTML = "";
    viewer.appendChild(host);

    if (!initializeRenderer()) {
      host.appendChild(
        Object.assign(document.createElement("p"), {
          className: "three-d-error",
          textContent: "O visualizador 3D não pôde ser inicializado neste dispositivo."
        })
      );
      return;
    }

    host.insertBefore(renderer.domElement, host.firstChild);
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(resizeRenderer);
      resizeObserver.observe(host);
    } else {
      window.addEventListener("resize", resizeRenderer);
    }
    resizeRenderer();
    animate();

    host.querySelector('[data-three-action="reset"]').addEventListener("click", function () {
      if (activeModel) {
        fitCamera(activeModel);
      }
    });
    host.querySelector('[data-three-action="clear"]').addEventListener("click", clearSelection);
  }

  window.OctoAnatomy3D = {
    mount: mount,
    renderSystem: renderSystem,
    clearSelection: clearSelection
  };

  mount();
  renderSystem("skeletal");
})();
