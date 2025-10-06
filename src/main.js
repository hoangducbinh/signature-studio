// ---------- DOM Ready & Controls ----------
document.addEventListener('DOMContentLoaded', initializeElements);
if (document.readyState !== 'loading') initializeElements();

function initializeElements() {
  const thresh = document.getElementById('thresh');
  const threshNum = document.getElementById('threshNum');
  
  if (!thresh || !threshNum) {
    console.error('Critical elements not found');
    return;
  }
  
  setupThresholdControls(thresh, threshNum);
  setupDragDrop();
  showUploadPrompt(); // Initialize with upload prompt
}

function setupThresholdControls(thresh, threshNum) {
  const debouncedThresh = debounce(async () => {
    if (!window.origImg) return;
    window.prepareWorkCanvas(window.origCanvas.width, window.origCanvas.height);
    await window.processAll();
  }, 150);

  const updateThreshold = () => {
    threshNum.value = thresh.value;
    debouncedThresh();
  };

  thresh.addEventListener('input', updateThreshold);
  thresh.addEventListener('change', updateThreshold);

  threshNum.addEventListener('input', () => {
    const val = parseInt(threshNum.value);
    if (!isNaN(val) && val >= 0 && val <= 255) {
      thresh.value = val;
      updateThreshold();
    }
  });
  
  threshNum.addEventListener('change', () => {
    const val = parseInt(threshNum.value);
    if (!isNaN(val) && val >= 0 && val <= 255) {
      thresh.value = val;
      updateThreshold();
    } else {
      threshNum.value = thresh.value;
    }
  });
}

// ---------- Elements & Config ----------
const fileInput = document.getElementById('fileInput');
const mainCanvas = document.getElementById('mainCanvas');
const uploadPrompt = document.getElementById('uploadPrompt');
const canvasTitle = document.getElementById('canvasTitle');
const canvasControls = document.getElementById('canvasControls');
const showOriginalBtn = document.getElementById('showOriginal');
const showResultBtn = document.getElementById('showResult');
const exportBtn = document.getElementById('exportBtn');
const resetBtn = document.getElementById('resetBtn');
const thresh = document.getElementById('thresh');
const threshNum = document.getElementById('threshNum');
const stroke = document.getElementById('stroke');
const strokeNum = document.getElementById('strokeNum');
const color = document.getElementById('color');
const colorHex = document.getElementById('colorHex');
const loadingModal = document.getElementById('loadingModal');

const INTERNAL_SCALE = 4;
// Bỏ MAX_DISPLAY_DIM - hiển thị ảnh gốc 100%

// ---------- State ----------
let origImg = null;
let workW = 0, workH = 0;
const workCanvas = document.createElement('canvas');
const origCanvas = document.createElement('canvas');
const outCanvas = document.createElement('canvas');
let alphaLoCanvas = document.createElement('canvas');
let previewReady = false;
let currentView = 'result'; // 'original' or 'result'

// Expose globals
window.origImg = null;
window.origCanvas = origCanvas;
window.prepareWorkCanvas = prepareWorkCanvas;
window.processAll = processAll;

const showLoading = () => loadingModal.classList.remove('hidden');
const hideLoading = () => loadingModal.classList.add('hidden');

// ---------- View Management ----------
function showUploadPrompt() {
  uploadPrompt.classList.remove('hidden');
  mainCanvas.classList.add('hidden');
  canvasControls.classList.add('hidden');
  canvasTitle.textContent = 'Tải ảnh chữ ký';
}

function showCanvas() {
  uploadPrompt.classList.add('hidden');
  mainCanvas.classList.remove('hidden');
  canvasControls.classList.remove('hidden');
  
  // Apply display optimizations after canvas content is set
  updateCanvasView();
}

function updateCanvasView() {
  if (currentView === 'original') {
    // Copy from origCanvas to mainCanvas with enhanced scaling
    mainCanvas.width = origCanvas.width;
    mainCanvas.height = origCanvas.height;
    
    const ctx = optimizeCanvasForDisplay(mainCanvas);
    
    ctx.clearRect(0, 0, origCanvas.width, origCanvas.height);
    ctx.drawImage(origCanvas, 0, 0);
    canvasTitle.textContent = 'Ảnh gốc';
    showOriginalBtn.classList.add('active');
    showResultBtn.classList.remove('active');
  } else {
    // Copy from outCanvas to mainCanvas with enhanced scaling
    mainCanvas.width = outCanvas.width;
    mainCanvas.height = outCanvas.height;
    
    const ctx = optimizeCanvasForDisplay(mainCanvas);
    
    ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
    ctx.drawImage(outCanvas, 0, 0);
    canvasTitle.textContent = 'Kết quả';
    showResultBtn.classList.add('active');
    showOriginalBtn.classList.remove('active');
  }
}

// ---------- Drag & Drop ----------
function setupDragDrop() {
  const canvasBody = document.querySelector('.canvas-body');
  
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    canvasBody.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  ['dragenter', 'dragover'].forEach(eventName => {
    canvasBody.addEventListener(eventName, () => {
      canvasBody.style.background = 'rgba(59, 130, 246, 0.1)';
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    canvasBody.addEventListener(eventName, () => {
      canvasBody.style.background = '';
    }, false);
  });

  canvasBody.addEventListener('drop', handleDrop, false);

  function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  }
}

// ---------- Helpers ----------
function drawImageToCanvas(img, canvas) {
  // Hiển thị ảnh với kích thước gốc 100% - không scale gì cả
  const w = img.width;
  const h = img.height;
  
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { 
    alpha: false,
    desynchronized: false,
    colorSpace: 'srgb'
  });
  
  // Enhanced settings for crisp rendering
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(img, 0, 0, w, h);
  
  return { w, h };
}

function prepareWorkCanvas(displayW, displayH) {
  workW = displayW * INTERNAL_SCALE;
  workH = displayH * INTERNAL_SCALE;
  workCanvas.width = workW;
  workCanvas.height = workH;
  
  const wctx = workCanvas.getContext('2d', { 
    willReadFrequently: true,
    alpha: false,
    desynchronized: false,
    colorSpace: 'srgb'
  });
  
  // Enhanced upscaling with better quality
  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = 'high';
  wctx.globalCompositeOperation = 'source-over';
  wctx.drawImage(origCanvas, 0, 0, workW, workH);
}

function debounce(fn, ms = 80) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), ms);
  };
}

// Enhanced canvas optimization for crisp display
function optimizeCanvasForDisplay(canvas) {
  const ctx = canvas.getContext('2d');
  
  // Get original dimensions
  const originalWidth = canvas.width;
  const originalHeight = canvas.height;
  
  // Calculate available container space
  const container = document.querySelector('.canvas-body');
  const containerRect = container.getBoundingClientRect();
  const availableWidth = containerRect.width - 16; // Account for padding
  const availableHeight = containerRect.height - 16;
  
  // Calculate scaling to fit container while maintaining aspect ratio
  const scaleX = availableWidth / originalWidth;
  const scaleY = availableHeight / originalHeight;
  const scale = Math.min(scaleX, scaleY);
  
  // Limit scaling between 1.2x and 3x for optimal display
  const minScale = Math.max(Math.min(scale, 3), 1.2);
  
  // Calculate final display size, ensuring it fits in container
  let displayWidth = originalWidth * minScale;
  let displayHeight = originalHeight * minScale;
  
  // Double check that it doesn't exceed container
  if (displayWidth > availableWidth) {
    const ratio = availableWidth / displayWidth;
    displayWidth = availableWidth;
    displayHeight *= ratio;
  }
  if (displayHeight > availableHeight) {
    const ratio = availableHeight / displayHeight;
    displayHeight = availableHeight;
    displayWidth *= ratio;
  }
  
  canvas.style.width = displayWidth + 'px';
  canvas.style.height = displayHeight + 'px';
  
  // High-DPI support
  const dpr = window.devicePixelRatio || 1;
  if (dpr > 1) {
    canvas.width = originalWidth * dpr;
    canvas.height = originalHeight * dpr;
    ctx.scale(dpr, dpr);
  }
  
  // Enhanced rendering settings for crispness
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  
  return ctx;
}

// ---------- Worker (SDF) ----------
// Sử dụng file worker riêng biệt để tránh CSP issues trên GitHub Pages
let worker;
try {
  worker = new Worker('./src/worker.js');
} catch (error) {
  console.error('Worker creation failed:', error);
  // Fallback for CSP issues
  try {
    worker = new Worker('./worker.js');
  } catch (error2) {
    console.error('Worker fallback failed:', error2);
    alert('Không thể khởi tạo Web Worker. Vui lòng thử refresh trang.');
  }
}

// Add error handling for worker
if (worker) {
  worker.addEventListener('error', (error) => {
    console.error('Worker error:', error);
    hideLoading();
    alert('Có lỗi xảy ra khi xử lý ảnh. Vui lòng thử lại.');
  });
}

// ---------- Rendering ----------
function renderColorWithAlphaCanvas(alphaCanvas) {
  if (!previewReady || !alphaCanvas.width || !alphaCanvas.height) return;
  
  const ctx = outCanvas.getContext('2d', { 
    alpha: true,
    desynchronized: false,
    colorSpace: 'srgb'
  });
  
  // Enhanced rendering with crisp quality
  ctx.imageSmoothingEnabled = false; // Disable for pixel-perfect alpha compositing
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.fillStyle = color.value || '#000000';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(alphaCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  
  // Update main canvas if showing result
  if (currentView === 'result') {
    updateCanvasView();
  }
}

function rebuildPreviewCanvasFromMask(mask, w, h) {
  previewReady = false;
  outCanvas.width = w;
  outCanvas.height = h;
  alphaLoCanvas.width = w;
  alphaLoCanvas.height = h;

  const actx = alphaLoCanvas.getContext('2d', { 
    willReadFrequently: true,
    alpha: true,
    desynchronized: false,
    colorSpace: 'srgb'
  });
  
  // Enhanced alpha canvas rendering
  actx.imageSmoothingEnabled = false; // Pixel-perfect alpha data
  const img = actx.createImageData(w, h);
  
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    img.data[i + 3] = mask[j];
  }
  
  actx.putImageData(img, 0, 0);
  previewReady = true;
  renderWithRegions();
}

// ---------- Build & Process ----------
async function buildBaseAsync() {
  if (!worker) {
    throw new Error('Worker not available');
  }
  
  const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
  const imgData = wctx.getImageData(0, 0, workW, workH);
  const pvW = Math.round(workW / INTERNAL_SCALE);
  const pvH = Math.round(workH / INTERNAL_SCALE);
  const customThreshold = thresh?.value ? parseInt(thresh.value) : undefined;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Worker timeout'));
    }, 30000); // 30 second timeout
    
    const onMsg = (e) => {
      if (e.data?.type === 'baseDone') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        resolve(e.data);
      } else if (e.data?.type === 'error') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        reject(new Error(e.data.message));
      }
    };
    
    worker.addEventListener('message', onMsg);
    worker.postMessage({
      type: 'buildBase',
      imgData,
      width: workW,
      height: workH,
      pvW,
      pvH,
      customThreshold
    });
  });
}

async function previewMorphAsync(strokePrevPx) {
  if (!worker) {
    throw new Error('Worker not available');
  }
  
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Worker timeout'));
    }, 15000); // 15 second timeout
    
    const onMsg = (e) => {
      if (e.data?.type === 'previewMask') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        const mask = new Uint8ClampedArray(e.data.mask);
        rebuildPreviewCanvasFromMask(mask, e.data.w, e.data.h);
        resolve();
      } else if (e.data?.type === 'error') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        reject(new Error(e.data.message));
      }
    };
    
    worker.addEventListener('message', onMsg);
    worker.postMessage({ type: 'previewMorph', strokePrevPx });
  });
}

async function processAll() {
  if (!origImg) {
    alert('Hãy tải ảnh chữ ký trước đã nhé!');
    return;
  }
  
  window.origImg = origImg;
  previewReady = false;
  showLoading();
  
  try {
    await buildBaseAsync();
    const sPrev = parseFloat(stroke.value) || 0;
    await previewMorphAsync(sPrev);
  } catch (err) {
    console.error(err);
    alert('Có lỗi khi xử lý ảnh.');
  } finally {
    hideLoading();
  }
}

// ---------- Export ----------
async function exportHiResMaskAsync(strokeHiPx) {
  if (!worker) {
    throw new Error('Worker not available');
  }
  
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Worker timeout'));
    }, 30000); // 30 second timeout
    
    const onMsg = (e) => {
      if (e.data?.type === 'exportMaskDone') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        resolve({ mask: new Uint8ClampedArray(e.data.mask), w: e.data.w, h: e.data.h });
      } else if (e.data?.type === 'error') {
        worker.removeEventListener('message', onMsg);
        clearTimeout(timeout);
        reject(new Error(e.data.message));
      }
    };
    
    worker.addEventListener('message', onMsg);
    worker.postMessage({ type: 'exportMask', strokeHiPx });
  });
}

async function exportPng() {
  if (!origImg) {
    alert('Chưa có kết quả để xuất.');
    return;
  }
  
  showLoading();
  
  try {
    const strokeHiPx = Math.round((parseFloat(stroke.value) || 0) * INTERNAL_SCALE);
    const { mask, w, h } = await exportHiResMaskAsync(strokeHiPx);

    // Tạo alpha canvas hi-res
    const hiAlpha = document.createElement('canvas');
    hiAlpha.width = w;
    hiAlpha.height = h;
    const hctx = hiAlpha.getContext('2d', { willReadFrequently: true });
    const img = hctx.createImageData(w, h);

    for (let i = 0; i < mask.length; i++) {
      const idx = i * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = 0;
      img.data[idx + 3] = mask[i];
    }
    hctx.putImageData(img, 0, 0);

    // Downscale về kích thước gốc
    const outW = origCanvas.width;
    const outH = origCanvas.height;
    const alphaOut = document.createElement('canvas');
    alphaOut.width = outW;
    alphaOut.height = outH;
    const actx = alphaOut.getContext('2d', { willReadFrequently: true });
    actx.imageSmoothingEnabled = true;
    actx.imageSmoothingQuality = 'high';
    actx.drawImage(hiAlpha, 0, 0, outW, outH);

    // Tạo ảnh cuối cùng với regions support
    const final = document.createElement('canvas');
    final.width = outW;
    final.height = outH;
    const fctx = final.getContext('2d', { willReadFrequently: true });
    
    if (selectedRegions.length === 0) {
      // Không có regions, dùng màu mặc định
      fctx.clearRect(0, 0, outW, outH);
      fctx.fillStyle = color.value || '#000000';
      fctx.fillRect(0, 0, outW, outH);
      fctx.globalCompositeOperation = 'destination-in';
      fctx.drawImage(alphaOut, 0, 0);
    } else {
      // Có regions, render theo regions với scale để match export size
      const scaleX = outW / outCanvas.width;
      const scaleY = outH / outCanvas.height;
      
      // Check if any regions have custom strokes
      const hasCustomStrokes = selectedRegions.some(region => region.stroke && region.stroke !== 0);
      
      if (!hasCustomStrokes) {
        // Simple case: all regions use default stroke
        fctx.clearRect(0, 0, outW, outH);
        fctx.fillStyle = color.value || '#000000';
        fctx.fillRect(0, 0, outW, outH);
        
        fctx.globalCompositeOperation = 'destination-in';
        fctx.drawImage(alphaOut, 0, 0);
        
        fctx.globalCompositeOperation = 'source-atop';
        selectedRegions.forEach(region => {
          fctx.fillStyle = region.color;
          fctx.fillRect(
            region.x * scaleX, 
            region.y * scaleY, 
            region.width * scaleX, 
            region.height * scaleY
          );
        });
      } else {
        // Complex case: regions with custom strokes - render base first
        fctx.clearRect(0, 0, outW, outH);
        fctx.fillStyle = color.value || '#000000';
        fctx.fillRect(0, 0, outW, outH);
        fctx.globalCompositeOperation = 'destination-in';
        fctx.drawImage(alphaOut, 0, 0);
        fctx.globalCompositeOperation = 'source-over';
        
        // Render each region with custom stroke effects
        selectedRegions.forEach(region => {
          fctx.save();
          fctx.beginPath();
          fctx.rect(
            region.x * scaleX, 
            region.y * scaleY, 
            region.width * scaleX, 
            region.height * scaleY
          );
          fctx.clip();
          
          if (region.stroke && region.stroke !== 0) {
            // Apply stroke effects for export (simplified)
            const exportStroke = region.stroke * scaleX; // Scale stroke for export
            
            if (region.stroke > 0) {
              // Expand effect
              fctx.filter = `blur(${Math.abs(exportStroke)}px)`;
            }
          }
          
          fctx.globalCompositeOperation = 'source-atop';
          fctx.fillStyle = region.color;
          fctx.fillRect(0, 0, outW, outH);
          
          fctx.filter = 'none';
          fctx.restore();
          fctx.globalCompositeOperation = 'source-over';
        });
      }
    }

    const url = final.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signature.png';
    a.click();

  } catch (e) {
    console.error(e);
    alert('Lỗi khi xuất PNG.');
  } finally {
    hideLoading();
  }
}

// Download button alternative for main canvas
function downloadMainCanvas() {
  if (!origImg) {
    alert('Chưa có ảnh để tải');
    return;
  }
  
  const link = document.createElement('a');
  link.download = 'signature-processed.png';
  link.href = mainCanvas.toDataURL();
  link.click();
}

// ---------- Process flow ----------
async function processAll() {
  if (!origImg) {
    alert('Hãy tải ảnh chữ ký trước đã nhé!');
    return;
  }
  
  window.origImg = origImg;
  previewReady = false;
  showLoading();
  
  try {
    await buildBaseAsync();
    const sPrev = parseFloat(stroke.value) || 0;
    await previewMorphAsync(sPrev);
  } catch (err) {
    console.error(err);
    alert('Có lỗi khi xử lý ảnh.');
  } finally {
    hideLoading();
  }
}

// Helper function to handle window resize
function handleCanvasResize() {
  if (origImg && mainCanvas.style.display !== 'none') {
    setTimeout(() => {
      updateCanvasView();
    }, 100);
  }
}

// Add resize event listener
window.addEventListener('resize', handleCanvasResize);

// ---------- Event Handlers ----------
function handleFile(file) {
  if (!file) return;

  showLoading();

  loadImage(file).then(async (img) => {
    const { w, h } = drawImageToCanvas(img, origCanvas);
    
    origImg = img;
    window.origImg = origImg;
    prepareWorkCanvas(w, h);

    // Show canvas and switch to result view
    currentView = 'result';
    showCanvas();

    await processAll();
    showSettingsPanel();

  }).catch(error => {
    console.error('Error loading image:', error);
    alert('Không mở được ảnh. Hãy thử file .jpg/.png/.webp khác');
  }).finally(() => {
    hideLoading();
  });
}

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  handleFile(file);
});

async function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không tải được ảnh'));
    reader.onload = (e) => { img.src = e.target.result; };
    reader.readAsDataURL(file);
  });
}

// Canvas view controls
showOriginalBtn.addEventListener('click', () => {
  currentView = 'original';
  updateCanvasView();
});

showResultBtn.addEventListener('click', () => {
  currentView = 'result';
  updateCanvasView();
});

function showSettingsPanel() {
  // Deactivate all nav buttons
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  
  // Activate settings button
  const settingsBtn = document.querySelector('[data-target="settings"]');
  if(settingsBtn) {
    settingsBtn.classList.add('active');
  }
  
  // Hide all panels
  document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
  
  // Show settings panel
  const settingsPanel = document.getElementById('panel-settings');
  if(settingsPanel) {
    settingsPanel.classList.remove('hidden');
  }
}

// Remove unused status functions
function updateCanvasStatus() {}
function clearCanvasStatus() {}

// Sidebar nav
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.getAttribute('data-target');
    document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
    const panel = document.getElementById('panel-' + target);
    if(panel) panel.classList.remove('hidden');
  });
});

// ---------- Settings Panel Controls ----------
// Process button removed - auto processing on file load
exportBtn.addEventListener('click', exportPng);

resetBtn.addEventListener('click', () => {
  // Reset all controls
  thresh && (thresh.value = 128);
  threshNum && (threshNum.value = 128);
  stroke.value = 0; 
  strokeNum.value = 0; 
  color.value = '#0000FF'; 
  colorHex.value = '#0000FF';
  fileInput.value = '';
  
  // Reset regions
  selectedRegions = [];
  isRegionMode = false;
  updateRegionsList();
  if (toggleRegionModeBtn) {
    toggleRegionModeBtn.classList.remove('active');
    toggleRegionModeBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
        <rect x="15" y="3" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
        <rect x="3" y="15" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
        <rect x="15" y="15" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
      </svg>
      Chọn vùng
    `;
    mainCanvas.style.cursor = 'default';
  }
  
  // Clear canvases
  const ctxO = origCanvas.getContext('2d');
  ctxO.clearRect(0, 0, origCanvas.width, origCanvas.height);
  const ctxOut = outCanvas.getContext('2d');
  ctxOut.clearRect(0, 0, outCanvas.width, outCanvas.height);
  const ctxMain = mainCanvas.getContext('2d');
  ctxMain.clearRect(0, 0, mainCanvas.width, mainCanvas.height);
  
  // Reset state
  origImg = null; 
  workW = 0; 
  workH = 0; 
  previewReady = false;
  currentView = 'result';
  alphaLoCanvas = document.createElement('canvas');
  window.origImg = null;
  
  // Show upload prompt
  showUploadPrompt();
  
  // Switch back to upload panel
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('[data-target="upload"]').classList.add('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
  document.getElementById('panel-upload').classList.remove('hidden');
});

// Thickness controls with debouncing
const debouncedStroke = debounce(async () => {
  if (!origImg) return;
  const sPrev = parseFloat(stroke.value) || 0;
  await previewMorphAsync(sPrev);
}, 80);

stroke.addEventListener('input', () => {
  strokeNum.value = stroke.value;
  debouncedStroke();
});

stroke.addEventListener('change', () => {
  strokeNum.value = stroke.value;
  debouncedStroke();
});

strokeNum.addEventListener('input', () => {
  const val = parseFloat(strokeNum.value);
  if (!isNaN(val) && val >= -5 && val <= 5) {
    stroke.value = val;
    debouncedStroke();
  }
});

strokeNum.addEventListener('change', () => {
  const val = parseFloat(strokeNum.value);
  if (!isNaN(val) && val >= -5 && val <= 5) {
    stroke.value = val;
    debouncedStroke();
  } else {
    strokeNum.value = stroke.value;
  }
});

// Color controls
function renderPreviewColorOnly() {
  if (previewReady && alphaLoCanvas.width && alphaLoCanvas.height) {
    renderWithRegions();
  }
}

color.addEventListener('change', () => { 
  colorHex.value = color.value; 
  renderPreviewColorOnly(); 
});

colorHex.addEventListener('input', () => {
  const hex = colorHex.value.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(hex)) { 
    color.value = hex; 
    renderPreviewColorOnly(); 
  }
});

colorHex.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const hex = colorHex.value.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      color.value = hex;
      renderPreviewColorOnly();
    } else {
      colorHex.value = color.value;
    }
  }
});

// ---------- Region Selection ----------
let isRegionMode = false;
let isSelecting = false;
let startX = 0, startY = 0;
let currentSelection = null;
let selectedRegions = [];

const toggleRegionModeBtn = document.getElementById('toggleRegionMode');
const regionsList = document.getElementById('regionsList');
const regionsContent = document.getElementById('regionsContent');
const clearAllRegionsBtn = document.getElementById('clearAllRegions');

// Toggle region selection mode
if (toggleRegionModeBtn) {
  toggleRegionModeBtn.addEventListener('click', () => {
    isRegionMode = !isRegionMode;
    toggleRegionModeBtn.classList.toggle('active', isRegionMode);
    
    if (isRegionMode) {
      toggleRegionModeBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
          <path d="M6 18L18 6M6 6l12 12" stroke="currentColor" stroke-width="2"/>
        </svg>
        Tắt chọn vùng
      `;
      mainCanvas.style.cursor = 'crosshair';
    } else {
      toggleRegionModeBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
          <rect x="15" y="3" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
          <rect x="3" y="15" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
          <rect x="15" y="15" width="6" height="6" stroke="currentColor" stroke-width="2" fill="none"/>
        </svg>
        Chọn vùng
      `;
      mainCanvas.style.cursor = 'default';
      clearCurrentSelection();
    }
  });
}

// Canvas mouse events for region selection
mainCanvas.addEventListener('mousedown', (e) => {
  if (!isRegionMode || !origImg) return;
  
  const rect = mainCanvas.getBoundingClientRect();
  // Get mouse position relative to canvas
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;
  
  // Convert to canvas coordinates directly (no additional scaling needed)
  startX = mouseX;
  startY = mouseY;
  isSelecting = true;
  
  clearCurrentSelection();
  e.preventDefault();
});

mainCanvas.addEventListener('mousemove', (e) => {
  if (!isRegionMode || !isSelecting || !origImg) return;
  
  const rect = mainCanvas.getBoundingClientRect();
  // Get mouse position relative to canvas
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;
  
  // Convert to canvas coordinates directly (no additional scaling needed)
  const currentX = mouseX;
  const currentY = mouseY;
  
  drawSelectionPreview(startX, startY, currentX, currentY);
  e.preventDefault();
});

mainCanvas.addEventListener('mouseup', (e) => {
  if (!isRegionMode || !isSelecting || !origImg) return;
  
  const rect = mainCanvas.getBoundingClientRect();
  // Get mouse position relative to canvas
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;
  
  const endX = mouseX;
  const endY = mouseY;
  
  // Create region if selection is large enough
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);
  
  if (width > 10 && height > 10) {
    // Convert display coordinates to original canvas coordinates for storage
    const originalWidth = currentView === 'original' ? origCanvas.width : outCanvas.width;
    const originalHeight = currentView === 'original' ? origCanvas.height : outCanvas.height;
    
    const scaleX = originalWidth / rect.width;
    const scaleY = originalHeight / rect.height;
    
    const region = {
      id: Date.now(),
      x: Math.min(startX, endX) * scaleX,
      y: Math.min(startY, endY) * scaleY,
      width: width * scaleX,
      height: height * scaleY,
      color: generateRandomColor(),
      stroke: 0 // Default stroke value
    };
    
    selectedRegions.push(region);
    updateRegionsList();
    renderWithRegions();
  }
  
  clearCurrentSelection();
  isSelecting = false;
  e.preventDefault();
});

// Helper functions for region selection
function generateRandomColor() {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'];
  return colors[Math.floor(Math.random() * colors.length)];
}

function drawSelectionPreview(x1, y1, x2, y2) {
  if (currentView !== 'result') return;
  
  // Redraw the base image first
  updateCanvasView();
  
  // The coordinates x1, y1, x2, y2 are already in original canvas coordinates
  // We need to draw them directly on the display canvas using the current scale
  const ctx = mainCanvas.getContext('2d');
  ctx.save();
  
  // Enhanced selection rendering
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.strokeStyle = '#007CF0';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  
  ctx.strokeRect(x, y, w, h);
  
  // Fill with semi-transparent color
  ctx.fillStyle = 'rgba(0, 124, 240, 0.1)';
  ctx.fillRect(x, y, w, h);
  
  ctx.restore();
}

function clearCurrentSelection() {
  currentSelection = null;
  if (currentView === 'result') {
    updateCanvasView();
  }
}

function updateRegionsList() {
  if (!regionsList || !regionsContent) return;
  
  if (selectedRegions.length === 0) {
    regionsList.classList.add('hidden');
    regionsContent.innerHTML = '<p class="no-regions">Chưa có vùng nào được chọn</p>';
  } else {
    regionsList.classList.remove('hidden');
    
    const html = selectedRegions.map((region, index) => `
      <div class="region-item" data-region-id="${region.id}">
        <div class="region-header">
          <div class="region-info">
            <input type="color" class="region-color" value="${region.color}" data-region-id="${region.id}">
            <span class="region-label">Vùng ${index + 1} (${Math.round(region.width)}×${Math.round(region.height)})</span>
          </div>
          <div class="region-controls">
            <button class="btn btn-secondary region-btn" onclick="deleteRegion(${region.id})">Xóa</button>
          </div>
        </div>
        <div class="region-color-input">
          <span class="region-color-label">Màu:</span>
          <input type="text" class="region-hex-input" value="${region.color}" placeholder="#FF0000" maxlength="7" data-region-id="${region.id}">
        </div>
        <div class="region-stroke">
          <span class="region-stroke-label">Nét:</span>
          <input type="range" class="region-stroke-slider" value="${region.stroke || 0}" min="-5" max="5" step="0.5" data-region-id="${region.id}">
          <input type="number" class="region-stroke-number" value="${region.stroke || 0}" min="-5" max="5" step="0.5" data-region-id="${region.id}">
        </div>
      </div>
    `).join('');
    
    regionsContent.innerHTML = html;
    
    // Add event listeners for color changes
    document.querySelectorAll('.region-color').forEach(input => {
      input.addEventListener('change', (e) => {
        const regionId = parseInt(e.target.dataset.regionId);
        const region = selectedRegions.find(r => r.id === regionId);
        if (region) {
          region.color = e.target.value;
          // Update corresponding hex input
          const hexInput = document.querySelector(`.region-hex-input[data-region-id="${regionId}"]`);
          if (hexInput) hexInput.value = e.target.value;
          renderWithRegions();
        }
      });
    });

    // Add event listeners for hex color input
    document.querySelectorAll('.region-hex-input').forEach(input => {
      input.addEventListener('input', (e) => {
        const regionId = parseInt(e.target.dataset.regionId);
        const region = selectedRegions.find(r => r.id === regionId);
        const hex = e.target.value.trim();
        
        if (region && /^#[0-9A-Fa-f]{6}$/.test(hex)) {
          region.color = hex;
          // Update corresponding color picker
          const colorInput = document.querySelector(`.region-color[data-region-id="${regionId}"]`);
          if (colorInput) colorInput.value = hex;
          renderWithRegions();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const regionId = parseInt(e.target.dataset.regionId);
          const region = selectedRegions.find(r => r.id === regionId);
          const hex = e.target.value.trim();
          
          if (region) {
            if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
              region.color = hex;
              // Update corresponding color picker
              const colorInput = document.querySelector(`.region-color[data-region-id="${regionId}"]`);
              if (colorInput) colorInput.value = hex;
              renderWithRegions();
            } else {
              // Reset to current color if invalid
              e.target.value = region.color;
            }
          }
        }
      });
    });

    // Add event listeners for stroke changes
    document.querySelectorAll('.region-stroke-slider').forEach(input => {
      input.addEventListener('input', (e) => {
        const regionId = parseInt(e.target.dataset.regionId);
        const region = selectedRegions.find(r => r.id === regionId);
        if (region) {
          region.stroke = parseFloat(e.target.value);
          // Update corresponding number input
          const numberInput = document.querySelector(`.region-stroke-number[data-region-id="${regionId}"]`);
          if (numberInput) numberInput.value = e.target.value;
          renderWithRegions();
        }
      });
    });

    document.querySelectorAll('.region-stroke-number').forEach(input => {
      input.addEventListener('input', (e) => {
        const regionId = parseInt(e.target.dataset.regionId);
        const region = selectedRegions.find(r => r.id === regionId);
        const val = parseFloat(e.target.value);
        if (region && !isNaN(val) && val >= -5 && val <= 5) {
          region.stroke = val;
          // Update corresponding slider
          const sliderInput = document.querySelector(`.region-stroke-slider[data-region-id="${regionId}"]`);
          if (sliderInput) sliderInput.value = val;
          renderWithRegions();
        }
      });

      input.addEventListener('change', (e) => {
        const regionId = parseInt(e.target.dataset.regionId);
        const region = selectedRegions.find(r => r.id === regionId);
        const val = parseFloat(e.target.value);
        if (region && !isNaN(val) && val >= -5 && val <= 5) {
          region.stroke = val;
          // Update corresponding slider
          const sliderInput = document.querySelector(`.region-stroke-slider[data-region-id="${regionId}"]`);
          if (sliderInput) sliderInput.value = val;
          renderWithRegions();
        } else {
          // Reset to current value if invalid
          e.target.value = region ? (region.stroke || 0) : 0;
        }
      });
    });
  }
}

// Delete region function (global for onclick)
window.deleteRegion = function(regionId) {
  selectedRegions = selectedRegions.filter(r => r.id !== regionId);
  updateRegionsList();
  renderWithRegions();
};

// Clear all regions event listener
if (clearAllRegionsBtn) {
  clearAllRegionsBtn.addEventListener('click', () => {
    selectedRegions = [];
    updateRegionsList();
    renderWithRegions();
  });
}

// Main render function with regions support
function renderWithRegions() {
  if (!previewReady || !alphaLoCanvas.width || !alphaLoCanvas.height) return;
  
  if (selectedRegions.length === 0) {
    // No regions, use default color
    renderColorWithAlphaCanvas(alphaLoCanvas);
    return;
  }
  
  // Check if any regions have custom stroke values
  const hasCustomStrokes = selectedRegions.some(region => region.stroke && region.stroke !== 0);
  
  if (!hasCustomStrokes) {
    // Simple case: all regions use default stroke
    const ctx = outCanvas.getContext('2d', { 
      alpha: true,
      desynchronized: false,
      colorSpace: 'srgb'
    });
    
    // Enhanced rendering settings
    ctx.imageSmoothingEnabled = false; // Pixel-perfect for clean regions
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
    
    // First, fill with default color
    ctx.fillStyle = color.value || '#000000';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    
    // Apply alpha mask with crisp rendering
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(alphaLoCanvas, 0, 0);
    
    // Apply regions with different colors
    ctx.globalCompositeOperation = 'source-atop';
    
    selectedRegions.forEach(region => {
      ctx.fillStyle = region.color;
      ctx.fillRect(Math.round(region.x), Math.round(region.y), 
                  Math.round(region.width), Math.round(region.height));
    });
    
    ctx.globalCompositeOperation = 'source-over';
  } else {
    // Complex case: regions have different strokes, need to render each separately
    renderRegionsWithCustomStrokes();
  }
  
  // Update main canvas if showing result
  if (currentView === 'result') {
    updateCanvasView();
  }
}

// Render regions with different stroke values
function renderRegionsWithCustomStrokes() {
  const ctx = outCanvas.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
  
  // Create a temporary canvas for composition
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = outCanvas.width;
  tempCanvas.height = outCanvas.height;
  const tempCtx = tempCanvas.getContext('2d');
  
  // First, render base with default stroke and color
  tempCtx.fillStyle = color.value || '#000000';
  tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
  tempCtx.globalCompositeOperation = 'destination-in';
  tempCtx.drawImage(alphaLoCanvas, 0, 0);
  tempCtx.globalCompositeOperation = 'source-over';
  
  // Copy base to output
  ctx.drawImage(tempCanvas, 0, 0);
  
  // For each region with custom stroke, we need to request worker to create custom mask
  // For now, we'll approximate by scaling the region slightly based on stroke
  selectedRegions.forEach(region => {
    if (region.stroke && region.stroke !== 0) {
      // Create clipping path for this region
      ctx.save();
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();
      
      // Calculate stroke offset (approximate)
      const strokeOffset = region.stroke * 2; // Rough approximation
      
      // Create temporary canvas for this region with modified alpha
      const regionCanvas = document.createElement('canvas');
      regionCanvas.width = outCanvas.width;
      regionCanvas.height = outCanvas.height;
      const regionCtx = regionCanvas.getContext('2d');
      
      // Apply stroke effect by scaling/blurring alpha
      if (region.stroke > 0) {
        // Expand effect - draw alpha slightly larger
        regionCtx.filter = `blur(${region.stroke}px)`;
        regionCtx.drawImage(alphaLoCanvas, 0, 0);
        regionCtx.filter = 'none';
      } else {
        // Shrink effect - draw alpha with erosion effect
        regionCtx.globalCompositeOperation = 'source-over';
        regionCtx.drawImage(alphaLoCanvas, 0, 0);
        
        // Apply erosion by using smaller composite operations
        regionCtx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < Math.abs(region.stroke); i++) {
          regionCtx.filter = 'blur(1px)';
          regionCtx.drawImage(alphaLoCanvas, 0, 0);
        }
        regionCtx.filter = 'none';
        regionCtx.globalCompositeOperation = 'source-over';
      }
      
      // Apply region color with modified alpha
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = region.color;
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      
      // Mask with region alpha
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(regionCanvas, 0, 0);
      
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // Normal region without custom stroke
      ctx.save();
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();
      
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = region.color;
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }
  });
}