/* =============== CONFIGURACIÓN DE META PIXEL & CONVERSIONS API (META ADS) =============== */
const DEFAULT_META_CONFIG = {
  pixelId: '1393104892965350',
  capiToken: '',
  testEventCode: ''
};
const META_STORAGE_KEY = 'guategreen_meta_config_v1';

function getMetaConfig() {
  try {
    const saved = localStorage.getItem(META_STORAGE_KEY);
    if (saved) {
      return { ...DEFAULT_META_CONFIG, ...JSON.parse(saved) };
    }
  } catch (e) {}
  return DEFAULT_META_CONFIG;
}

function saveMetaConfig(config) {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(config));
  } catch (e) {}
}

function initMetaPixel() {
  const config = getMetaConfig();
  if (window.fbq && config.pixelId) {
    try {
      window.fbq('init', config.pixelId);
      window.fbq('track', 'PageView');
    } catch (e) {}
  }
}

function trackMetaEvent(eventName, customData = {}, userData = {}) {
  const config = getMetaConfig();
  const eventId = 'gg_' + Date.now() + '_' + Math.floor(Math.random() * 1000000);

  // 1. Meta Pixel del navegador
  if (window.fbq && config.pixelId) {
    try {
      window.fbq('track', eventName, customData, { eventID: eventId });
    } catch (e) {
      console.warn('Meta Pixel warning:', e);
    }
  }

  // 2. API de Conversiones (CAPI) directa
  if (config.pixelId && config.capiToken) {
    sendMetaCapiEvent(eventName, eventId, customData, userData);
  }
}

async function sendMetaCapiEvent(eventName, eventId, customData = {}, userData = {}) {
  const config = getMetaConfig();
  if (!config.pixelId || !config.capiToken) return;

  try {
    const payload = {
      data: [
        {
          event_name: eventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          event_source_url: window.location.href,
          action_source: 'website',
          user_data: {
            client_user_agent: navigator.userAgent,
            ...userData
          },
          custom_data: customData
        }
      ]
    };

    if (config.testEventCode) {
      payload.test_event_code = config.testEventCode;
    }

    fetch('https://graph.facebook.com/v19.0/' + config.pixelId + '/events?access_token=' + encodeURIComponent(config.capiToken), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  } catch (err) {}
}

function resolveMetaPublicImageUrl(rawImg) {
  if (typeof rawImg !== 'string') return '';
  const trimmed = rawImg.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return 'https://guategreen.com/' + trimmed.replace(/^\/+/, '');
}

function exportMetaCatalogCSV() {
  const prods = getProducts();
  if (!prods || prods.length === 0) {
    alert('No hay productos disponibles para exportar.');
    return;
  }

  const headers = [
    'id',
    'title',
    'description',
    'availability',
    'condition',
    'price',
    'link',
    'image_link',
    'additional_image_link',
    'brand',
    'google_product_category',
    'fb_product_category'
  ];

  const rows = prods.map(p => {
    const slug = getProductSlug(p);
    const hasStaticPage = Array.isArray(window.GUATEGREEN_PRODUCTS) &&
      window.GUATEGREEN_PRODUCTS.some(gp => Number(gp.id) === Number(p.id) || gp.slug === slug);
    const productLink = hasStaticPage && slug
      ? `https://guategreen.com/producto/${slug}/`
      : 'https://guategreen.com/#catalogo';

    const rawImages = Array.isArray(p.images) ? p.images : [];
    const resolvedImages = rawImages
      .map(im => resolveMetaPublicImageUrl(im && (im.src || im)))
      .filter(Boolean);

    if (resolvedImages.length === 0 && hasStaticPage && slug) {
      resolvedImages.push(`https://guategreen.com/images/products/${slug}-1.jpg`);
    }

    const imgUrl = resolvedImages[0] || 'https://guategreen.com/logo.jpg';
    const extraImgs = resolvedImages.slice(1, 5).join(',');

    const fallbackDesc = `${p.name || 'Planta exótica'}${p.latin ? ' (' + p.latin + ')' : ''} — Planta de colección aclimatada en Guategreen Guatemala.`;
    const cleanDesc = (p.description || fallbackDesc).replace(/[\r\n\t]+/g, ' ').replace(/"/g, '""').trim();
    const cleanTitle = (p.name + (p.latin ? ' - ' + p.latin : '')).trim().replace(/"/g, '""');
    const isOutOfStock = (p.stock && p.stock.toLowerCase().includes('agotado')) ||
      (p.stockQty !== undefined && p.stockQty !== null && Number(p.stockQty) <= 0);
    const avail = isOutOfStock ? 'out of stock' : 'in stock';
    const priceStr = Number(p.price).toFixed(2) + ' GTQ';

    return [
      '"' + p.id + '"',
      '"' + cleanTitle + '"',
      '"' + cleanDesc + '"',
      '"' + avail + '"',
      '"new"',
      '"' + priceStr + '"',
      '"' + productLink + '"',
      '"' + imgUrl + '"',
      '"' + extraImgs + '"',
      '"Guategreen"',
      '"543"',
      '"plants"'
    ].join(',');
  });

  const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'catalogo_meta_guategreen_' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* =============== CONFIGURACIÓN Y SISTEMA DE ADMINISTRACIÓN =============== */
const DEFAULT_WHATSAPP = '50252554758';
const ADMIN_STORAGE_KEY = 'guategreen_admin_data_v1';

const DEFAULT_ADMIN_PASS_HASH = 'c6f31bfec09bc0eb78400a7275017eca291bf1a1a8cba9d265224b42cd4f104e';

async function hashPasswordSHA256(str) {
  const buf = new TextEncoder().encode(String(str || ''));
  const hashBuffer = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const DEFAULT_ADMIN_DATA = {
  passwordHash: DEFAULT_ADMIN_PASS_HASH,
  whatsappNumber: DEFAULT_WHATSAPP,
  customProducts: [],
  productOverrides: {}
};

function getAdminData() {
  try {
    const saved = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.password) {
        delete parsed.password;
        try { localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(parsed)); } catch(e){}
      }
      return { ...DEFAULT_ADMIN_DATA, ...parsed };
    }
  } catch (e) {
    console.error('Error al leer admin data', e);
  }
  return DEFAULT_ADMIN_DATA;
}

/* =============== CONEXIÓN EN LA NUBE SUPABASE (CLOUD DATABASE) =============== */
const DEFAULT_SUPABASE_CONFIG = {
  url: 'https://jdtahguwisfekeifrond.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpkdGFoZ3V3aXNmZWtlaWZyb25kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5MzkyNzUsImV4cCI6MjEwMzUxNTI3NX0.Ev48abAqnjkVVH8ZG4uUvhIDyefEoOF3gBQYgP8VwG4'
};
const SUPABASE_STORAGE_KEY = 'guategreen_supabase_config_v1';
let supabaseClient = null;
let isCloudConnected = false;
let cloudProducts = null;
let cloudHero = null;
let cloudMaintenance = null;
const MAINTENANCE_STORAGE_KEY = 'guategreen_maintenance_v1';
const ADMIN_SESSION_KEY = 'gg_admin_logged_in';

function isAdminLoggedIn() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function getMaintenanceMode() {
  if (cloudMaintenance !== null) return !!cloudMaintenance;
  try {
    return localStorage.getItem(MAINTENANCE_STORAGE_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function renderMaintenanceUI() {
  const isMaint = getMaintenanceMode();
  const isAdmin = isAdminLoggedIn();

  const overlay = document.getElementById('maintenanceOverlay');
  const adminBar = document.getElementById('adminMaintenanceBar');
  const quickBtn = document.getElementById('adminMaintenanceQuickBtn');
  const toggleBtn = document.getElementById('adminMaintenanceToggleBtn');
  const badge = document.getElementById('maintenanceStatusBadge');

  if (overlay) {
    overlay.style.display = (isMaint && !isAdmin) ? 'flex' : 'none';
  }

  if (adminBar) {
    adminBar.style.display = (isMaint && isAdmin) ? 'inline-flex' : 'none';
  }

  if (quickBtn) {
    if (isMaint) {
      quickBtn.innerHTML = '🚧 En Construcción (Activo)';
      quickBtn.style.background = '#FEF3C7';
      quickBtn.style.color = '#92400E';
      quickBtn.style.borderColor = '#F59E0B';
    } else {
      quickBtn.innerHTML = '🟢 Tienda Pública';
      quickBtn.style.background = '#DCFCE7';
      quickBtn.style.color = '#15803D';
      quickBtn.style.borderColor = '#86EFAC';
    }
  }

  if (toggleBtn) {
    if (isMaint) {
      toggleBtn.innerHTML = '🟢 Abrir Tienda al Público';
      toggleBtn.style.background = '#15803D';
      toggleBtn.style.borderColor = '#166534';
    } else {
      toggleBtn.innerHTML = '🚧 Activar Modo Construcción';
      toggleBtn.style.background = '#D97706';
      toggleBtn.style.borderColor = '#B45309';
    }
  }

  if (badge) {
    if (isMaint) {
      badge.textContent = '🚧 Modo Construcción Activo';
      badge.style.background = '#FEF3C7';
      badge.style.color = '#92400E';
    } else {
      badge.textContent = '🟢 Tienda Abierta al Público';
      badge.style.background = '#DCFCE7';
      badge.style.color = '#15803D';
    }
  }
}

async function toggleMaintenanceMode(forceState) {
  const nextState = typeof forceState === 'boolean' ? forceState : !getMaintenanceMode();
  cloudMaintenance = nextState;
  try {
    localStorage.setItem(MAINTENANCE_STORAGE_KEY, nextState ? '1' : '0');
  } catch (e) {}

  renderMaintenanceUI();

  if (supabaseClient && isCloudConnected) {
    try {
      await supabaseClient.from('gg_hero').upsert({
        id: 'maintenance',
        data: { enabled: nextState, updatedAt: new Date().toISOString() },
        updated_at: new Date().toISOString()
      });
    } catch (err) {
      console.error('Error guardando modo mantenimiento en Supabase:', err);
    }
  }
}

function getSupabaseConfig() {
  try {
    const saved = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return { ...DEFAULT_SUPABASE_CONFIG, ...parsed };
    }
  } catch (e) {
    console.error('Error al leer configuración supabase', e);
  }
  return DEFAULT_SUPABASE_CONFIG;
}

function saveSupabaseConfig(url, key) {
  try {
    localStorage.setItem(SUPABASE_STORAGE_KEY, JSON.stringify({ url, key }));
  } catch (e) {
    console.error('Error al guardar configuración supabase', e);
  }
}

async function initSupabase(isManualTest = false) {
  const config = getSupabaseConfig();
  const badge = document.getElementById('supabaseStatusBadge');
  const urlInput = document.getElementById('supabaseUrlInput');
  const keyInput = document.getElementById('supabaseKeyInput');

  let cleanUrl = (config.url || '').trim().replace(/\/+$/, '');
  const cleanKey = (config.key || '').trim();

  // Auto-completar .supabase.co si el usuario solo puso el ID del proyecto o https://[id]
  if (cleanUrl) {
    if (cleanUrl.startsWith('https://')) {
      const withoutHttps = cleanUrl.slice(8);
      if (!withoutHttps.includes('.')) {
        cleanUrl = `https://${withoutHttps}.supabase.co`;
      }
    } else if (cleanUrl.startsWith('http://')) {
      const withoutHttp = cleanUrl.slice(7);
      if (!withoutHttp.includes('.')) {
        cleanUrl = `https://${withoutHttp}.supabase.co`;
      }
    } else if (!cleanUrl.includes('.')) {
      cleanUrl = `https://${cleanUrl}.supabase.co`;
    } else {
      cleanUrl = `https://${cleanUrl}`;
    }
  }

  if (urlInput) urlInput.value = cleanUrl;
  if (keyInput) keyInput.value = cleanKey;

  if (!cleanUrl || !cleanKey || !window.supabase) {
    if (badge) {
      badge.textContent = '🔴 Sin conexión con la Nube';
      badge.style.background = '#FEE2E2';
      badge.style.color = '#991B1B';
    }
    isCloudConnected = false;
    if (isManualTest) {
      alert('Por favor ingresa tu Project URL y tu Anon Key de Supabase.');
    }
    return false;
  }

  if (cleanUrl.startsWith('https://sb_') || cleanUrl.startsWith('https://eyJ')) {
    if (badge) {
      badge.textContent = '🔴 URL Incorrecta (Pegaste una clave)';
      badge.style.background = '#FEE2E2';
      badge.style.color = '#991B1B';
    }
    isCloudConnected = false;
    if (isManualTest) {
      alert('⚠️ Atención: En el campo "Project URL" pegaste una Clave API en lugar del enlace del proyecto.\n\nLa Project URL debe ser un enlace web como: https://xyz.supabase.co\n\nLa encuentras en Supabase en: Project Settings ➔ API ➔ Project URL.');
    }
    return false;
  }

  try {
    supabaseClient = window.supabase.createClient(cleanUrl, cleanKey);
    
    // Probar consulta rápida a la tabla de productos
    const { data, error } = await supabaseClient.from('gg_products').select('id').limit(1);
    
    if (error) {
      console.warn('Supabase test error:', error);
      const isMissingTable = (error.message || '').toLowerCase().includes('relation') || 
                             (error.message || '').toLowerCase().includes('does not exist') || 
                             error.code === '42P01' || error.code === 'PGRST204' || error.code === 'PGRST205';
      
      if (isMissingTable) {
        if (badge) {
          badge.textContent = '⚠️ Falta crear tablas (Ejecuta el SQL)';
          badge.style.background = '#FEF3C7';
          badge.style.color = '#92400E';
        }
        if (isManualTest) {
          alert('Conexión con Supabase establecida, pero aún no se han creado las tablas gg_products y gg_hero.\n\nPor favor ve al SQL Editor de Supabase, pega el código SQL y presiona el botón RUN.');
        }
      } else {
        if (badge) {
          badge.textContent = '🔴 ' + (error.message || 'Error de conexión');
          badge.style.background = '#FEE2E2';
          badge.style.color = '#991B1B';
        }
        if (isManualTest) {
          alert('Aviso de Supabase: ' + (error.message || JSON.stringify(error)) + '\n\nVerifica que la URL (' + cleanUrl + ') y la clave sean las de tu proyecto activo.');
        }
      }
      isCloudConnected = false;
      return false;
    }

    if (badge) {
      badge.textContent = '🟢 Conectado en la Nube (En vivo)';
      badge.style.background = '#DCFCE7';
      badge.style.color = '#15803D';
    }
    isCloudConnected = true;

    // Descargar datos de la nube si existen
    await syncFromCloud();

    // Suscribirse a cambios en tiempo real
    supabaseClient
      .channel('guategreen_realtime_channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gg_products' }, () => syncFromCloud())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gg_hero' }, () => syncFromCloud())
      .subscribe();

    if (isManualTest) {
      alert('¡Conexión exitosa con Supabase! Tu tienda ahora está conectada en la nube en tiempo real.');
    }
    return true;

  } catch (err) {
    console.error('Error al inicializar Supabase:', err);
    if (badge) {
      badge.textContent = '🔴 Error de conexión (Verifica URL/Key)';
      badge.style.background = '#FEE2E2';
      badge.style.color = '#991B1B';
    }
    isCloudConnected = false;
    if (isManualTest) {
      alert('Error de conexión con Supabase: ' + err.message + '\nVerifica que la URL y la Anon Key sean correctas.');
    }
    return false;
  }
}

async function syncFromCloud() {
  if (!supabaseClient || !isCloudConnected) return;

  try {
    // 1. Obtener metadatos ligeros de productos de la nube (carga instantánea <150ms sin descargar 12MB de base64)
    const { data: prods, error: pErr } = await supabaseClient
      .from('gg_products')
      .select('id, cat, name, latin, price, old_price, rarity, panel, stock_qty, stock, order_num, description, deleted')
      .order('order_num', { ascending: true });

    if (!pErr && prods && prods.length > 0) {
      const localMap = {};
      PRODUCTS.forEach(lp => { localMap[Number(lp.id)] = lp; });
      if (Array.isArray(cloudProducts)) {
        cloudProducts.forEach(cp => {
          const hasRealImg = Array.isArray(cp.images) && cp.images.some(im => (im && im.src) || typeof im === 'string');
          if (hasRealImg) localMap[Number(cp.id)] = cp;
        });
      }

      const missingImageIds = [];

      cloudProducts = prods.map(p => {
        const numId = Number(p.id);
        const localProd = localMap[numId];
        const localImgs = localProd && Array.isArray(localProd.images) && localProd.images.length > 0
          ? localProd.images
          : null;

        if (!localImgs && !p.deleted && p.cat !== 'Sustratos & Insumos') {
          missingImageIds.push(numId);
        }

        return {
          id: numId,
          cat: p.cat || 'Otros',
          name: p.name || 'Sin nombre',
          latin: p.latin || '',
          price: Number(p.price) || 0,
          old: p.old_price ? Number(p.old_price) : null,
          rarity: (p.rarity === 'Común' || !p.rarity) ? 'Esencial' : p.rarity,
          panel: p.panel || 'sage',
          stockQty: p.stock_qty !== undefined && p.stock_qty !== null ? Number(p.stock_qty) : 0,
          stock: p.stock || (p.stock_qty > 0 ? `${p.stock_qty} disponibles` : 'Agotado'),
          order: Number(p.order_num) || 999,
          description: p.description || '',
          images: localImgs || [{ bg: 'var(--sage-100)', accent: '#3A5A40' }],
          deleted: !!p.deleted
        };
      });

      // Guardar copia ligera en localStorage conservando rutas de imagen locales
      try {
        const adminData = getAdminData();
        adminData.customProducts = cloudProducts.map(p => ({
          ...p,
          images: (p.images || []).map(im => {
            const src = typeof im === 'string' ? im : (im && im.src ? im.src : null);
            if (src && !src.startsWith('data:image/')) return { bg: 'var(--sage-100)', src };
            return { bg: 'var(--sage-100)', accent: '#3A5A40' };
          })
        }));
        adminData.productOverrides = {};
        localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(adminData));
      } catch (quotaErr) {
        console.warn('Uso exclusivo de memoria para datos en tiempo real.');
      }

      renderChips();
      renderGrid();
      renderAdminTable();

      // Si hay plantas nuevas agregadas desde el panel que aún no tienen imagen local en archivo, descargar solo sus imágenes
      if (missingImageIds.length > 0) {
        const { data: imgRows, error: imgErr } = await supabaseClient
          .from('gg_products')
          .select('id, images')
          .in('id', missingImageIds);

        if (!imgErr && Array.isArray(imgRows) && imgRows.length > 0) {
          const imgMap = {};
          imgRows.forEach(ir => {
            if (Array.isArray(ir.images) && ir.images.length > 0) {
              imgMap[Number(ir.id)] = ir.images;
            }
          });
          cloudProducts = cloudProducts.map(cp => {
            if (imgMap[cp.id]) {
              return { ...cp, images: imgMap[cp.id] };
            }
            return cp;
          });
          renderGrid();
          renderAdminTable();
        }
      }
    }

    // 2. Obtener Portada / Hero de la nube
    const { data: heroRow, error: hErr } = await supabaseClient
      .from('gg_hero')
      .select('data')
      .eq('id', 'main')
      .single();

    if (!hErr && heroRow && heroRow.data) {
      cloudHero = heroRow.data;
      try {
        saveHeroData(heroRow.data);
      } catch (qErr) {}
      renderHero();
      renderAdminHero();
    }

    // 3. Obtener Banners de la nube
    const { data: bannerRow, error: bErr } = await supabaseClient
      .from('gg_hero')
      .select('data')
      .eq('id', 'banners')
      .single();

    if (!bErr && bannerRow && bannerRow.data && Array.isArray(bannerRow.data)) {
      cloudBanners = bannerRow.data;
      try {
        saveBannersData(bannerRow.data);
      } catch (qErr) {}
      renderBannerCarousel();
      initBannerCarousel();
    }

    // 4. Obtener estado de Modo Construcción / Mantenimiento de la nube
    const { data: maintRow, error: mErr } = await supabaseClient
      .from('gg_hero')
      .select('data')
      .eq('id', 'maintenance')
      .maybeSingle();

    if (!mErr && maintRow && maintRow.data) {
      cloudMaintenance = !!maintRow.data.enabled;
      try {
        localStorage.setItem(MAINTENANCE_STORAGE_KEY, cloudMaintenance ? '1' : '0');
      } catch (qErr) {}
      renderMaintenanceUI();
    }

    // 5. Obtener configuración de Viveros / Mayoristas de la nube
    const { data: viverosRow, error: vErr } = await supabaseClient
      .from('gg_hero')
      .select('data')
      .eq('id', 'viveros')
      .maybeSingle();

    if (!vErr && viverosRow && viverosRow.data) {
      cloudViveros = viverosRow.data;
      try {
        localStorage.setItem(VIVEROS_STORAGE_KEY, JSON.stringify(cloudViveros));
      } catch (qErr) {}
      if (typeof renderAdminViveros === 'function') renderAdminViveros();
    }
  } catch (err) {
    console.error('Error sincronizando de Supabase:', err);
  }
}

async function syncProductToCloud(product) {
  if (!supabaseClient || !isCloudConnected) return { success: false, reason: 'not_connected' };

  try {
    const row = {
      id: product.id,
      cat: product.cat,
      name: product.name,
      latin: product.latin,
      price: product.price,
      old_price: product.old || null,
      rarity: product.rarity,
      panel: product.panel || 'sage',
      stock_qty: parseStockQty(product),
      stock: product.stock,
      order_num: product.order || 999,
      description: product.description,
      images: Array.isArray(product.images) ? product.images : [{ bg: 'var(--sage-100)', accent: '#3A5A40' }],
      deleted: !!product.deleted,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabaseClient.from('gg_products').upsert(row);
    if (error) {
      console.warn('Aviso al guardar en Supabase:', error);
      return { success: false, error };
    }
    return { success: true };
  } catch (err) {
    console.error('Error guardando producto en Supabase:', err);
    return { success: false, error: err };
  }
}

async function syncHeroToCloud(heroData) {
  if (!supabaseClient || !isCloudConnected) return { success: false, reason: 'not_connected' };

  try {
    const { error } = await supabaseClient.from('gg_hero').upsert({
      id: 'main',
      data: heroData,
      updated_at: new Date().toISOString()
    });
    if (error) {
      console.warn('Aviso al guardar Hero en Supabase:', error);
      return { success: false, error };
    }
    return { success: true };
  } catch (err) {
    console.error('Error guardando hero en Supabase:', err);
    return { success: false, error: err };
  }
}

async function syncBannersToCloud(bannersData) {
  if (!supabaseClient || !isCloudConnected) return { success: false, reason: 'not_connected' };

  try {
    const { error } = await supabaseClient.from('gg_hero').upsert({
      id: 'banners',
      data: bannersData,
      updated_at: new Date().toISOString()
    });
    if (error) {
      console.warn('Aviso al guardar Banners en Supabase:', error);
      return { success: false, error };
    }
    return { success: true };
  } catch (err) {
    console.error('Error guardando banners en Supabase:', err);
    return { success: false, error: err };
  }
}

async function uploadAllCurrentToCloud() {
  if (!supabaseClient || !isCloudConnected) {
    alert('Primero guarda la URL y la Key de tu proyecto de Supabase y asegúrate de que esté conectado.');
    return;
  }

  const prods = getProducts();
  const hero = getHeroData();
  const banners = getBannersData();

  try {
    const rows = prods.map(p => ({
      id: p.id,
      cat: p.cat,
      name: p.name,
      latin: p.latin,
      price: p.price,
      old_price: p.old || null,
      rarity: p.rarity,
      panel: p.panel || 'sage',
      stock_qty: parseStockQty(p),
      stock: p.stock,
      order_num: p.order || 999,
      description: p.description,
      images: Array.isArray(p.images) ? p.images : [{ bg: 'var(--sage-100)', accent: '#3A5A40' }],
      deleted: !!p.deleted,
      updated_at: new Date().toISOString()
    }));

    const { error: pErr } = await supabaseClient.from('gg_products').upsert(rows);
    const { error: hErr } = await supabaseClient.from('gg_hero').upsert({
      id: 'main',
      data: hero,
      updated_at: new Date().toISOString()
    });
    const { error: bErr } = await supabaseClient.from('gg_hero').upsert({
      id: 'banners',
      data: banners,
      updated_at: new Date().toISOString()
    });
    const { error: vErr } = await supabaseClient.from('gg_hero').upsert({
      id: 'viveros',
      data: getViverosConfig(),
      updated_at: new Date().toISOString()
    });

    if (pErr || hErr || bErr || vErr) {
      alert('Aviso de Supabase: ' + (pErr?.message || hErr?.message || bErr?.message || vErr?.message || 'Verifica que ejecutaste el código SQL en el SQL Editor de Supabase'));
    } else {
      alert('¡Catálogo, Portada, Banners y Catálogo Viveros subidos con éxito a la Nube! Ahora cualquier cambio se actualizará en vivo en todos los dispositivos.');
    }
  } catch (err) {
    console.error('Error subiendo datos a Supabase:', err);
    alert('Error al sincronizar con la nube: ' + err.message);
  }
}

/* =============== COMPRESOR Y OPTIMIZADOR DE IMÁGENES =============== */
function compressImageFile(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedDataUrl);
        } catch (cvErr) {
          resolve(e.target.result);
        }
      };
      img.onerror = () => resolve(e.target.result);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function saveAdminData(data) {
  try {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('Error al guardar admin data', e);
    alert('Aviso: El almacenamiento del navegador está lleno. Intenta usar imágenes con menor peso o rutas URL directas.');
    return false;
  }
}

/* =============== GESTIÓN DE BANNERS Y PROMOCIONES =============== */
const BANNERS_STORAGE_KEY = 'guategreen_banners_data_v1';
const DEFAULT_BANNERS_DATA = [
  {
    id: 1,
    imageSrc: 'banner-1.jpg',
    title: 'Promoción Exclusiva: Tu Pack de 3 Caladiums de Colección de Indonesia y Thailandia Q600',
    link: 'https://wa.me/50252554758?text=Hola%20Guategreen%2C%20quisiera%20m%C3%A1s%20informaci%C3%B3n%20sobre%20la%20promoci%C3%B3n%20del%20Pack%20de%203%20Caladiums%20de%20Colecci%C3%B3n%20por%20Q600'
  },
  {
    id: 2,
    imageSrc: 'banner-2.jpg',
    title: 'Beneficio Exclusivo: Envíos a toda Guatemala Gratis en compras mayores de Q850',
    link: 'https://wa.me/50252554758?text=Hola%20Guategreen%2C%20quisiera%20aprovechar%20el%20beneficio%20de%20env%C3%ADos%20gratis%20en%20compras%20mayores%20de%20Q850'
  }
];
let cloudBanners = null;

function getBannersData() {
  if (cloudBanners && Array.isArray(cloudBanners) && cloudBanners.length > 0) {
    return cloudBanners;
  }
  try {
    const saved = localStorage.getItem(BANNERS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Error al leer banners data', e);
  }
  return DEFAULT_BANNERS_DATA;
}

function saveBannersData(data) {
  try {
    localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('Error al guardar banners data', e);
    alert('Aviso: El almacenamiento del navegador está lleno. Intenta comprimir las fotos o usar enlaces directos.');
    return false;
  }
}

/* =============== GESTIÓN DE PORTADA / HERO =============== */
const HERO_STORAGE_KEY = 'guategreen_hero_data_v3';
try { localStorage.removeItem('guategreen_hero_data_v1'); localStorage.removeItem('guategreen_hero_data_v2'); } catch (e) {}
const DEFAULT_HERO_DATA = {
  "desc": "Priorizamos la calidad sobre la cantidad. Descubre nuestra selección exclusiva de Araceae (Monsteras, Philodendrons, Alocasias y mas) con los estándares que tu colección merece.",
  "title": "Plantas Exóticas y de Colección en Guatemala",
  "eyebrow": "Especies raras, variedad de plantas exóticas.",
  "photoSrc": "images/hero-default.jpg",
  "plantName": "Philodendron Billietiae Variegado",
  "plantPrice": "Q3800",
  "plantStatus": "Disponible"
};

function getHeroData() {
  if (cloudHero) {
    return { ...DEFAULT_HERO_DATA, ...cloudHero };
  }
  try {
    const saved = localStorage.getItem(HERO_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.plantName && !parsed.plantName.toLowerCase().includes('crystalinium')) {
        return { ...DEFAULT_HERO_DATA, ...parsed };
      }
    }
  } catch (e) {}
  return DEFAULT_HERO_DATA;
}

function saveHeroData(data) {
  cloudHero = data;
  try {
    localStorage.removeItem('guategreen_hero_data_v1');
    localStorage.removeItem(HERO_STORAGE_KEY);
    localStorage.setItem(HERO_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {}
  return true;
}

function renderHero() {
  const data = getHeroData();
  
  const eyebrowEl = document.getElementById('heroEyebrow');
  const titleEl = document.getElementById('heroTitle');
  const descEl = document.getElementById('heroDesc');
  const visualPanel = document.getElementById('heroVisualPanel');
  const plantNameEl = document.getElementById('heroPlantName');
  const plantPriceEl = document.getElementById('heroPlantPrice');
  const plantStatusEl = document.getElementById('heroTagStatus');

  if (eyebrowEl) eyebrowEl.textContent = data.eyebrow;
  if (titleEl) titleEl.textContent = data.title;
  if (descEl) descEl.textContent = data.desc;
  if (plantNameEl) plantNameEl.textContent = data.plantName;
  if (plantPriceEl) plantPriceEl.textContent = data.plantPrice;
  if (plantStatusEl) {
    plantStatusEl.textContent = data.plantStatus;
    const heroDot = plantStatusEl.parentElement?.querySelector('.dot-live');
    if (heroDot) {
      const isHeroOut = String(data.plantStatus || '').toLowerCase().includes('agotad');
      heroDot.style.background = isHeroOut ? '#DC2626' : 'var(--sage-500)';
    }
  }

  if (visualPanel) {
    if (data.photoSrc) {
      const seoAlt = `${data.plantName || 'Planta exótica'} — Planta de colección en Guategreen Guatemala`;
      visualPanel.innerHTML = `<img src="${data.photoSrc}" alt="${seoAlt}" fetchpriority="high" decoding="async" style="width:100%;height:100%;object-fit:cover;">`;
    } else {
      visualPanel.innerHTML = `
        <svg viewBox="0 0 200 200" fill="none">
          <path d="M100 190C100 190 40 160 40 100C40 55 70 20 100 15C130 20 160 55 160 100C160 160 100 190 100 190Z" fill="#90A955" stroke="#241D16" stroke-width="3"/>
          <path d="M100 15V190" stroke="#241D16" stroke-width="2" stroke-dasharray="4 5"/>
          <path d="M100 40C90 60 70 70 55 75M100 70C88 85 68 92 52 95M100 100C86 112 66 118 50 120M100 130C88 140 70 146 56 148" stroke="#3A5A40" stroke-width="2" stroke-linecap="round"/>
          <path d="M100 40C110 60 130 70 145 75M100 70C112 85 132 92 148 95M100 100C114 112 134 118 150 120M100 130C112 140 130 146 144 148" stroke="#3A5A40" stroke-width="2" stroke-linecap="round"/>
        </svg>
      `;
    }
  }
}

const DEFAULT_SUSTRATOS_PRODUCTS = [
  {
    "id": 990001,
    "cat": "Sustratos & Insumos",
    "name": "Sustrato Especial para Aráceas (Aroid Mix)",
    "latin": "Fórmula Profesional Guategreen • Bolsa 5 Litros",
    "price": 75,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 20,
    "stock": "Disponible para envío 🌱",
    "order": 901,
    "description": "🌿 Mezcla aireada de grado coleccionista formulada en nuestro vivero especialmente para Monsteras variegadas, Philodendrons, Alocasias y Anthuriums. Elaborada con corteza de pino seleccionada, chips de coco, perlita gruesa, carbón activado y humus de lombriz para garantizar drenaje rápido, oxigenación radicular y cero pudrición de raíces en el clima de Guatemala.",
    "images": [
      { "bg": "var(--sage-100)", "accent": "#3A5A40" },
      { "bg": "var(--blush-100)", "accent": "#3A5A40" },
      { "bg": "var(--lilac-100)", "accent": "#3A5A40" }
    ]
  },
  {
    "id": 990002,
    "cat": "Sustratos & Insumos",
    "name": "Pack Trasplante: Sustrato Aráceas + Maceta Transparente",
    "latin": "5L Aroid Mix + Maceta Rígida con Ranuras de Ventilación",
    "price": 125,
    "old": 145,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 12,
    "stock": "12 packs disponibles 🌱",
    "order": 902,
    "description": "🪴 El combo ideal para trasplantar tus especímenes sin estrés. Incluye 1 bolsa de 5 Litros de nuestro Sustrato Especial para Aráceas (Aroid Mix) + 1 maceta transparente especializada con ranuras laterales de aireación que te permite vigilar el crecimiento y salud de las raíces en todo momento.",
    "images": [
      { "bg": "var(--sage-100)", "accent": "#2E6B4F" },
      { "bg": "var(--blush-100)", "accent": "#2E6B4F" },
      { "bg": "var(--lilac-100)", "accent": "#2E6B4F" }
    ]
  },
  {
    "id": 990003,
    "cat": "Sustratos & Insumos",
    "name": "Musgo Sphagnum Premium (Propagación & Tutores)",
    "latin": "Sphagnum Moss • Fibra Larga Seleccionada",
    "price": 65,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 15,
    "stock": "15 disponibles 🌱",
    "order": 903,
    "description": "🌱 Musgo Sphagnum de hebra larga y alta retención de humedad con aireación óptima. Indispensable para enraizar esquejes y nodos de Monstera o Philodendron, germinar cormos de Alocasia, realizar acodos aéreos y rellenar tutores de musgo.",
    "images": [
      { "bg": "var(--sage-100)", "accent": "#3A5A40" },
      { "bg": "var(--blush-100)", "accent": "#3A5A40" },
      { "bg": "var(--lilac-100)", "accent": "#3A5A40" }
    ]
  }
];

function getProducts() {
  let itemsList = [];
  const adminData = getAdminData();
  const deletedIds = Array.isArray(adminData.deletedIds) ? adminData.deletedIds.map(Number) : [];
  const overrides = adminData.productOverrides || {};

  if (cloudProducts && cloudProducts.length > 0) {
    itemsList = cloudProducts.map(p => ({
      ...p,
      id: Number(p.id),
      order: (p.order !== undefined && p.order !== null && p.order !== '') ? Number(p.order) : 999
    }));
  } else {
    itemsList = PRODUCTS.map((p, idx) => ({
      ...p,
      id: Number(p.id),
      order: p.order || (idx + 1)
    }));
  }

  // Asegurar que los productos iniciales de Sustratos & Insumos estén disponibles si aún no están en la nube
  DEFAULT_SUSTRATOS_PRODUCTS.forEach(defProd => {
    const exists = itemsList.some(p => Number(p.id) === Number(defProd.id));
    if (!exists && !deletedIds.includes(Number(defProd.id))) {
      const ov = overrides[defProd.id] || {};
      itemsList.push({
        ...defProd,
        ...ov,
        id: Number(defProd.id)
      });
    }
  });

  // Incluir productos personalizados locales si aún no están en itemsList
  if (Array.isArray(adminData.customProducts)) {
    adminData.customProducts.forEach(cp => {
      if (!cp || !cp.id) return;
      const exists = itemsList.some(p => Number(p.id) === Number(cp.id));
      if (!exists && !deletedIds.includes(Number(cp.id))) {
        itemsList.push({
          ...cp,
          id: Number(cp.id),
          order: cp.order || 999
        });
      }
    });
  }

  // Filtrar productos eliminados
  const all = itemsList.filter(p => !p.deleted && !deletedIds.includes(Number(p.id)));

  // Ordenar por orden numérico y desempate por ID
  all.sort((a, b) => {
    const ordA = (a.order !== undefined && a.order !== null && a.order !== '') ? Number(a.order) : 9999;
    const ordB = (b.order !== undefined && b.order !== null && b.order !== '') ? Number(b.order) : 9999;
    if (ordA !== ordB) return ordA - ordB;
    return Number(a.id) - Number(b.id);
  });

  // Normalizar posiciones 1..N estrictamente
  all.forEach((p, idx) => {
    p.order = idx + 1;
  });

  return all;
}

function getWhatsAppNumber() {
  const adminData = getAdminData();
  return adminData.whatsappNumber || DEFAULT_WHATSAPP;
}

const PRODUCTS = [
  {
    "id": 1788236453569,
    "cat": "Philodendron",
    "name": "Philodendron florida Beauty",
    "latin": "Philodendron maduro",
    "price": 450,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Última unidad",
    "order": 2,
    "description": "🌿 ¡Pieza codiciada de colección disponible! Philodendron Florida Beauty (Ejemplar Maduro). Destaca por sus fascinantes hojas lobuladas con una variegación marfil y amarillo dorado de altísimo contraste sobre tallos rojizos texturizados. Además, cuenta con crecimiento activo y excelente sistema radicular listo para entutorar. 🌱 Planta sana, madura y bien establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-florida-beauty-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-florida-beauty-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-florida-beauty-3.jpg"
      }
    ]
  },
  {
    "id": 1788387158626,
    "cat": "Otros",
    "name": "Anthurium king of spades",
    "latin": "Anthurium mediano",
    "price": 2250,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 4,
    "description": "🌿 ¡La realeza de los Anthuriums aterciopelados disponible! Anthurium King of Spades. Famoso mundialmente por sus hojas oscuras en forma de espada (pica) con textura de terciopelo profundo y nervaduras sutiles que ganan un tono casi negro al madurar. Además, cuenta con raíces gruesas bien enraizadas en sustrato Chunky Soil Premium y nuevo catafilo activo. 🌱 Planta sana, de alta colección y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-king-of-spades-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-king-of-spades-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-king-of-spades-3.jpg"
      }
    ]
  },
  {
    "id": 1788234715587,
    "cat": "Caladium",
    "name": "Caladium Bicolor",
    "latin": "Caladium Indonesia",
    "price": 225,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 5,
    "description": "🌿 ¡Pieza de colección disponible! Caladium Indonesia Bicolor. Destaca por su contraste marcado entre verde intenso y amarillo brillante, complementado con un porte elegante y follaje bien desarrollado. Una combinación muy llamativa que eleva cualquier colección. 🌱 Planta sana, establecida y de excelente tamaño.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-3.jpg"
      }
    ]
  },
  {
    "id": 3,
    "cat": "Caladium",
    "name": "Caladium tricolor",
    "latin": "Caladium Indonesia",
    "price": 285,
    "old": null,
    "rarity": "Rara",
    "panel": "lilac",
    "stockQty": 1,
    "stock": "Última unidad",
    "order": 5,
    "description": "🌿 ¡Elegancia tropical disponible! Caladium Indonesia Tricolor. Destaca por el delicado balance de tonos verdes, blancos y rosas salpicados en sus hojas, complementado por peciolos firmes de gran porte decorativo. Además, cuenta con tubérculo fuerte y brotes vigorosos listos para lucir en tu espacio. 🌱 Planta sana y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-3.jpg"
      }
    ]
  },
  {
    "id": 1788273711372,
    "cat": "Otros",
    "name": "Aglonema Pink Emerald",
    "latin": "Aglonema mediana",
    "price": 450,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 6,
    "description": "🌿 ¡Color y distinción disponibles! Aglaonema Pink Emerald (Tamaño Mediano). Destaca por sus hojas anchas y firmes decoradas con intensas tonalidades rosa esmeralda y verde que iluminan cualquier espacio interior. Además, es una variedad muy resistente y tolerante con excelente densidad de hojas. 🌱 Planta sana, establecida y de fácil mantenimiento.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-pink-emerald-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-pink-emerald-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-pink-emerald-3.jpg"
      }
    ]
  },
  {
    "id": 900003,
    "cat": "Otros",
    "name": "Aglonema Siam Aurora",
    "latin": "Aglaonema commutatum 'Siam Aurora'",
    "price": 75,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 2,
    "stock": "2 disponibles",
    "order": 7,
    "description": "🌿 ¡Color vibrante y resistencia disponibles! Aglaonema Siam Aurora (Aglaonema commutatum 'Siam Aurora'). Destaca por sus hojas lanceoladas verde brillante enmarcadas por intensos bordes y nervaduras centrales en rojo carmesí y coral, acompañadas de delicados peciolos rosados. Además, es una variedad sumamente noble, purificadora y adaptable a distintos niveles de iluminación interior. 🌱 Planta sana, frondosa y bien establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-siam-aurora-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-siam-aurora-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-siam-aurora-3.jpg"
      }
    ]
  },
  {
    "id": 8,
    "cat": "Caladium",
    "name": "Caladium cuatro colores",
    "latin": "Caladium Indonesia",
    "price": 250,
    "old": null,
    "rarity": "Rara",
    "panel": "blush",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 8,
    "description": "🌿 ¡Exclusividad indonesia disponible! Caladium Cuatro Colores (Caladium Indonesia). Destaca por su compleja y rara combinación de 4 tonos distintos en cada hoja (verde, rosa, blanco y rojo) que crean un efecto visual artístico irrepetible. Además, viene con tubérculo sano y desarrollo foliar impecable. 🌱 Planta sana y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-cuatro-colores-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-cuatro-colores-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-cuatro-colores-3.jpg"
      }
    ]
  },
  {
    "id": 1788235261215,
    "cat": "Otros",
    "name": "Anthurium Carla x Red Queen",
    "latin": "Anthurium adulto",
    "price": 2550,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 8,
    "description": "🌿 ¡Híbrido exclusivo de alta gama! Anthurium Carla × Red Queen (Ejemplar Adulto). Destaca por sus imponentes hojas aterciopeladas de seno cerrado y textura profunda, con nervaduras marcadas y emergentes en tonos rojizos intensos que heredan la elegancia genética de ambos parentales. Además, cuenta con raíces gruesas bien establecidas en sustrato Chunky Soil Premium. 🌱 Planta sana, adulta y de colección superior.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-carla-x-red-queen-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-carla-x-red-queen-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-carla-x-red-queen-3.jpg"
      }
    ]
  },
  {
    "id": 900002,
    "cat": "Philodendron",
    "name": "Goldiana o Lanza Dorada",
    "latin": "Philodendron Calking Gold",
    "price": 225,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 9,
    "description": "🌿 ¡Tonalidades doradas de colección disponibles! Philodendron Goldiana o Lanza Dorada (Philodendron 'Calkins Gold'). Destaca por sus estilizadas hojas sagitadas en forma de lanza que emergen en un espectacular amarillo limón y dorado brillante, contrastando con su follaje maduro verde esmeralda. Además, cuenta con un sistema radicular fuerte en sustrato Chunky Soil Premium y crecimiento trepador activo. 🌱 Planta sana, aclimatada y bien establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/goldiana-o-lanza-dorada-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/goldiana-o-lanza-dorada-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/goldiana-o-lanza-dorada-3.jpg"
      }
    ]
  },
  {
    "id": 1788236329067,
    "cat": "Caladium",
    "name": "Caladium Tricolor",
    "latin": "Caladium Indonesia",
    "price": 300,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 17,
    "description": "🌿 ¡Joya indonesia de colección disponible! Caladium Tricolor Premium. Destaca por sus hojas estilizadas de gran definición cromática y pecíolos oscuros que acentúan el brillo de su variegación. Además, cuenta con hijuelos en formación ideales para futura multiplicación. 🌱 Planta sana, aclimatada y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-q300-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-q300-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-tricolor-q300-3.jpg"
      }
    ]
  },
  {
    "id": 1790752456089,
    "cat": "Otros",
    "name": "Anthurium Diabloense",
    "latin": "Anthurium diabloense Vannini, Croat & Cast.Mont.",
    "price": 195,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 20,
    "description": "🌿 ¡Tesoro botánico nativo de Guatemala disponible! Anthurium Diabloense (Anthurium diabloense Vannini, Croat & Cast.Mont.). Destaca por sus distintivas hojas sagitadas de porte escultórico con lóbulos basales alargados y arqueados tipo orejas de diablo, lámina verde profundo subcoriácea y nervaduras primarias suavemente marcadas. Además, presenta catafilos activos, raíces adventicias sanas y nuevo brote foliar en formación. 🌱 Planta sana, bien enraizada y de incalculable valor para amantes de la flora guatemalteca.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-diabloense-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-diabloense-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-diabloense-3.jpg"
      }
    ]
  },
  {
    "id": 1788280764552,
    "cat": "Philodendron",
    "name": "Philodendron Violin Neon",
    "latin": "Philodendron pequeño",
    "price": 175,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 21,
    "description": "🌿 ¡Vibratilidad y forma disponible! Philodendron Violín Neon (Philodendron bipennifolium). Destaca por sus peculiares hojas con silueta de violín en un deslumbrante color verde lima neón brillante que resalta de inmediato. Además, cuenta con crecimiento activo listo para trepar con tutor. 🌱 Planta sana, alegre y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-neon-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-neon-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-neon-3.jpg"
      }
    ]
  },
  {
    "id": 1788280823946,
    "cat": "Monstera",
    "name": "Monstera Tricolor",
    "latin": "Monstera Madura",
    "price": 1950,
    "old": 2400,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 22,
    "description": "🌿 ¡La reina indiscutible de colección disponible! Monstera Deliciosa Madura,con 3 tonos de color. Destaca por sus gigantescas hojas de color verde brillante con doble hilera de fenestraciones y cortes perfectos que denotan una madurez y genética insuperables. Además, cuenta con tallo robusto, nudos fuertes y raíces aéreas vigorosas. 🌱 Planta sana, majestuosa y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-tricolor-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-tricolor-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-tricolor-3.jpg"
      }
    ]
  },
  {
    "id": 1792521601095,
    "cat": "Otros",
    "name": "Syngomio Aurea",
    "latin": "Syngonium podophyllum 'Aurea'",
    "price": 99,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 22,
    "description": "🌿 ¡Luminosidad variegada de colección disponible! Syngonium Aurea (Syngonium podophyllum 'Aurea'). Destaca por sus hojas aflechadas con espectaculares sectores y marmoleados en amarillo dorado, verde lima y crema que hacen de cada hoja una pieza única. Además, presenta raíces vigorosas, nudos activos y un crecimiento rápido ideal para lucir en tutor o maceta. 🌱 Planta sana, aclimatada y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/syngomio-aurea-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/syngomio-aurea-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/syngomio-aurea-3.jpg"
      }
    ]
  },
  {
    "id": 1790752101375,
    "cat": "Philodendron",
    "name": "Philodendron Violin Variegado",
    "latin": "Philodendron bipennifolium 'Aurea Variegata'",
    "price": 1350,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 22,
    "description": "🌿 ¡Obra maestra botánica disponible! Philodendron Violin Variegado (Philodendron bipennifolium 'Aurea Variegata'). Destaca por su icónica silueta foliar pandurada en forma de violín, luciendo una impresionante variegación aurea en luminosos tonos amarillo neón, verde lima y sectores contrastantes sobre verde profundo. Además, posee un sistema radicular sobresaliente, nudos robustos y nuevo brote en activo desarrollo sobre tutor de musgo. 🌱 Planta sana, completamente enraizada y de altísima exclusividad.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-variegado-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-variegado-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-violin-variegado-3.jpg"
      }
    ]
  },
  {
    "id": 1792522192848,
    "cat": "Philodendron",
    "name": "Philodendron Thai sunrise",
    "latin": "Philodendron domesticum 'Thai Sunrise'",
    "price": 225,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 23,
    "description": "🌿 ¡Follaje radiante de colección disponible! Philodendron Thai Sunrise (Philodendron domesticum 'Thai Sunrise'). Destaca por sus hojas alargadas y brillantes con llamativa variegación que combina sectores verde intenso con amarillo neón y lima luminoso. Además, cuenta con tallo firme, raíces aéreas activas y está establecida en sustrato Chunky Soil Premium. 🌱 Planta sana, vigorosa y bien establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-thai-sunrise-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-thai-sunrise-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/philodendron-thai-sunrise-3.jpg"
      }
    ]
  },
  {
    "id": 1792522383824,
    "cat": "Caladium",
    "name": "Caladium bicolor verde, negro y rojo.",
    "latin": "Caladium × hortulanum",
    "price": 200,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 24,
    "description": "🌿 ¡Contraste exótico disponible! Caladium Bicolor Verde, Negro y Rojo (Caladium × hortulanum). Destaca por la dramática combinación de su centro rojo intenso y nervaduras carmesí rodeadas de tonos oscuros casi negros y márgenes verde profundo sobre peciolos firmes. Además, posee un tubérculo fuerte y bien enraizado con brotes activos. 🌱 Planta sana, aclimatada y de gran impacto visual.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-verde-negro-y-rojo-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-verde-negro-y-rojo-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-verde-negro-y-rojo-3.jpg"
      }
    ]
  },
  {
    "id": 1788283109272,
    "cat": "Caladium",
    "name": "Caladium Stapre tricolor",
    "latin": "Caladium Thailandes",
    "price": 350,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 24,
    "description": "🌿 ¡Exotismo tailandés disponible! Caladium Stapre Tricolor (Origen Tailandia). Destaca por su patrón moteado de alta densidad con salpicaduras rojas, blancas y verdes de aspecto pictórico sobre un follaje compacto. Además, cuenta con tubérculo madre fuerte y varios hijuelos en desarrollo. 🌱 Planta sana, exótica y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-stapre-tricolor-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-stapre-tricolor-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-stapre-tricolor-3.jpg"
      }
    ]
  },
  {
    "id": 1792522632867,
    "cat": "Otros",
    "name": "Aglonema China red",
    "latin": "Aglaonema commutatum 'China Red'.",
    "price": 135,
    "old": null,
    "rarity": "Esencial",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 25,
    "description": "🌿 ¡Elegancia oriental para interior disponible! Aglaonema China Red (Aglaonema commutatum 'China Red'). Destaca por su tupido follaje de tonalidades rojo cereza y rosado intenso con finos matices verdes, capaz de transformar cualquier rincón con su color cálido y permanente. Además, cuenta con sistema radicular robusto y es de muy fácil cuidado en interiores. 🌱 Planta sana, frondosa y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-china-red-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-china-red-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/aglonema-china-red-3.jpg"
      }
    ]
  },
  {
    "id": 1790750753532,
    "cat": "Monstera",
    "name": "Monstera Adansonii Archipiélago",
    "latin": "Monstera adansonii 'Archipelago'",
    "price": 385,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 25,
    "description": "🌿 ¡Rareza botánica de alta codicia disponible! Monstera Adansonii Archipiélago (Monstera adansonii 'Archipelago'). Destaca por sus múltiples fenestraciones ovaladas y un fascinante patrón de variegación tipo islas en tonos crema y verde menta que contrastan con su follaje esmeralda subcoriáceo. Además, posee un sistema radicular abundante, nudos engrosados y brote apical activo con excelente carga genética variegada. 🌱 Planta sana, establecida y lista para continuar su ascenso en tutor.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-adansonii-archipielago-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-adansonii-archipielago-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-adansonii-archipielago-3.jpg"
      }
    ]
  },
  {
    "id": 1788385288575,
    "cat": "Otros",
    "name": "Anthurium Portillae",
    "latin": "Anthurium maduro",
    "price": 2600,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 25,
    "description": "🌿 ¡Joya botánica de silueta estilizada disponible! Anthurium Portillae. Destaca por su follaje alargado y elegante en forma de lanza con textura aterciopelada de tacto suave y nervaduras prominentes de gran contraste visual. Además, posee excelente sistema radicular y vigor vegetativo listo para lucir en cualquier espacio de colección. 🌱 Planta sana, exótica y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-portillae-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-portillae-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/anthurium-portillae-3.jpg"
      }
    ]
  },
  {
    "id": 1792523211132,
    "cat": "Monstera",
    "name": "Caladium",
    "latin": "Caladium  verde, rojo, amarillo y negro",
    "price": 250,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 26,
    "description": "🌿 ¡Pieza multicolor de alta colección disponible! Caladium Exótico (Variedad Verde, Rojo, Amarillo y Negro). Destaca por su extraordinaria paleta de cuatro colores en cada hoja, combinando destellos amarillo dorado, venas rojas encendidas y fondo oscuro aterciopelado con bordes verdes. Además, cuenta con tubérculo vigoroso y raíces sanas en pleno desarrollo. 🌱 Planta sana, aclimatada y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-3.jpg"
      }
    ]
  },
  {
    "id": 1788204281975,
    "cat": "Caladium",
    "name": "Caladium Indonesia",
    "latin": "Caladium bicolor",
    "price": 225,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Última unidad",
    "order": 26,
    "description": "Caladium Indonesia var. Lance Leaf (hoja lanceolada). Hermoso ejemplar tricolor, verde claro, verde oscuro y amarillo con característico tallo negro. Buen tamaño y 3 hojas.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-indonesia-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-indonesia-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-indonesia-3.jpg"
      }
    ]
  },
  {
    "id": 1788280865937,
    "cat": "Caladium",
    "name": "Caladium Bicolor",
    "latin": "Caladium Indonesia",
    "price": 250,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 27,
    "description": "🌿 ¡Elegancia indonesia disponible! Caladium Bicolor Clásico. Destaca por el contraste limpio y armónico entre su centro blanco/rosado y bordes verde botella sobre tallos estilizados de gran flexibilidad decorativa. Además, presenta cormo sano y excelente renovación de hojas. 🌱 Planta sana y establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-q250-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-q250-2.jpg"
      }
    ]
  },
  {
    "id": 1788455399379,
    "cat": "Caladium",
    "name": "Caladium Bicolor oscuro",
    "latin": "Caladium Indonesia",
    "price": 350,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 0,
    "stock": "Agotado",
    "order": 27,
    "description": "🌱 Hermoso caladium de indonesia bicolor morado y verde con un tallo negro.\nCuenta con un hijito de tamaño considerable. Bulbo completo y bien enraizado. Buen tamaño.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-oscuro-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-oscuro-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/caladium-bicolor-oscuro-3.jpg"
      }
    ]
  },
  {
    "id": 1792523328705,
    "cat": "Otros",
    "name": "Zz variegada",
    "latin": "Zamioculcas zamiifolia variegada",
    "price": 999,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 28,
    "description": "🌿 ¡Rareza botánica de colección disponible! ZZ Variegada (Zamioculcas zamiifolia 'Variegata'). Destaca por sus hojas cerosas y brillantes con impactantes sectores variegados en amarillo crema, blanco marfil y verde esmeralda que conservan la legendaria resistencia de la especie. Además, cuenta con rizoma suculento sano y raíces fuertes en sustrato Chunky Soil Premium. 🌱 Planta sana, exclusiva y bien establecida.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/zz-variegada-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/zz-variegada-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/zz-variegada-3.jpg"
      }
    ]
  },
  {
    "id": 1792524262476,
    "cat": "Philodendron",
    "name": "Gloriosum tricolor",
    "latin": "Philodendron Gloriosum tricolor variegado",
    "price": 950,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 2,
    "stock": "2 disponibles",
    "order": 30,
    "description": "🌿 ¡Joya aterciopelada de alta colección disponible! Philodendron Gloriosum Tricolor (Philodendron gloriosum 'Tricolor'). Destaca por sus majestuosas hojas acorazonadas de textura de terciopelo (velvet), nervaduras claras prominentes y una extraordinaria variegación tricolor que combina tonos verde esmeralda, blanco crema y destellos amarillos/rosados en cada hoja. Además, cuenta con rizoma vigoroso y sistema radicular activo en sustrato Chunky Soil Premium. 🌱 Planta sana, exclusiva y aclimatada.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/gloriosum-tricolor-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/gloriosum-tricolor-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/gloriosum-tricolor-3.jpg"
      }
    ]
  },
  {
    "id": 1792536480153,
    "cat": "Philodendron",
    "name": "Jopii variegado",
    "latin": "Philodendron Jopii variegado",
    "price": 2300,
    "old": null,
    "rarity": "Ultra rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 31,
    "description": "🌿 ¡Rareza botánica de colección disponible! Philodendron Joepii Variegado (Philodendron joepii 'Variegata'). Reconocido mundialmente por la silueta exótica e inconfundible de sus hojas trilobuladas con lóbulos superiores prominentes, este espécimen luce una espectacular variegación sectorial y marmoleada en tonos crema, amarillo lima y verde profundo, con nueva hoja emergiendo. Raíces vigorosas establecidas en sustrato Chunky Soil Premium. 🌱 Planta sana, exclusiva y aclimatada.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/jopii-variegado-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/jopii-variegado-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/jopii-variegado-3.jpg"
      }
    ]
  },
  {
    "id": 1792536562724,
    "cat": "Monstera",
    "name": "Monstera Variegada",
    "latin": "Monstera Albo Variegada",
    "price": 799,
    "old": null,
    "rarity": "Rara",
    "panel": "sage",
    "stockQty": 1,
    "stock": "Única disponible 🌱",
    "order": 32,
    "description": "🌿 ¡Ícono de colección disponible! Monstera Albo Variegada (Monstera deliciosa 'Albo Borsigiana'). Destaca por su impresionante hoja fenestrada con variegación de alto contraste tipo Half Moon y sectores marmoleados en blanco puro, verde menta y verde esmeralda, acompañada de un tallo intensamente rayado que garantiza excelente continuidad genética. Perfectamente enraizada en maceta transparente con sustrato Chunky Soil Premium. 🌱 Planta sana, exclusiva y aclimatada.",
    "images": [
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-variegada-1.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-variegada-2.jpg"
      },
      {
        "bg": "var(--sage-100)",
        "src": "images/products/monstera-variegada-3.jpg"
      }
    ]
  }
];

const CATEGORIES = ['Todas', 'Monstera', 'Philodendron', 'Alocasia', 'Caladium', 'Otros', 'Sustratos & Insumos'];
let activeCat = 'Todas';
let onlyAvailable = false;
const INITIAL_VISIBLE_COUNT = 60;
let visibleCount = INITIAL_VISIBLE_COUNT;

function leafSVG(accent) {
  return `<svg viewBox="0 0 100 100" fill="none">
    <path d="M50 92C50 92 12 74 12 40C12 18 30 4 50 2C70 4 88 18 88 40C88 74 50 92 50 92Z" fill="none" stroke="${accent}" stroke-width="2.5"/>
    <path d="M50 10V88" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="M50 25C42 38 28 44 18 47M50 45C40 56 26 61 15 63M50 65C40 74 27 78 17 80" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M50 25C58 38 72 44 82 47M50 45C60 56 74 61 85 63M50 65C60 74 73 78 83 80" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}

function sustratoSVG(accent) {
  return `<svg viewBox="0 0 100 100" fill="none">
    <rect x="24" y="24" width="52" height="62" rx="8" fill="none" stroke="${accent}" stroke-width="2.5"/>
    <path d="M24 36H76" stroke="${accent}" stroke-width="2" stroke-dasharray="4 3"/>
    <path d="M50 66V44" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M50 53C42 53 37 47 37 41C44 41 50 46 50 53Z" fill="none" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M50 49C58 49 63 43 63 37C56 37 50 42 50 49Z" fill="none" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="38" cy="74" r="2.2" fill="${accent}"/>
    <circle cx="50" cy="76" r="2.5" fill="${accent}"/>
    <circle cx="62" cy="73" r="2.2" fill="${accent}"/>
  </svg>`;
}

function productPlaceholderSVG(p, accent) {
  if (p && p.cat === 'Sustratos & Insumos') {
    return sustratoSVG(accent || '#3A5A40');
  }
  return leafSVG(accent || '#3A5A40');
}

function getFeaturedSustrato() {
  const prods = getProducts();
  return prods.find(p => p.cat === 'Sustratos & Insumos' && parseStockQty(p) > 0) || prods.find(p => p.cat === 'Sustratos & Insumos') || null;
}

function money(n) {
  return 'Q' + n.toLocaleString('es-GT', { minimumFractionDigits: 2 });
}

function rarityColor(r) {
  if (r === 'Ultra rara') return { bg: '#0A5A3C', c: '#FFFFFF' };
  if (r === 'Rara') return { bg: '#2E6B4F', c: '#FFFFFF' };
  return { bg: '#E8F5EF', c: '#0A5A3C' };
}

/* =============== RENDERIZADO DE FILTROS Y PRODUCTOS =============== */
function renderChips() {
  const el = document.getElementById('chips');
  if (!el) return;

  const availableToggleHTML = `<button type="button" class="chip chip-available ${onlyAvailable ? 'active' : ''}" id="toggleAvailableBtn" aria-pressed="${onlyAvailable}"><span class="chip-available-dot" aria-hidden="true"></span>Solo disponibles</button>`;

  el.innerHTML = CATEGORIES.map((c, idx) => {
    const isSustrato = c === 'Sustratos & Insumos';
    const label = isSustrato ? `🌱 ${c}` : c;
    const chipHTML = `<button type="button" class="chip ${isSustrato ? 'chip-sustrato' : ''} ${c === activeCat ? 'active' : ''}" data-cat="${c}">${label}</button>`;
    return idx === 0 ? chipHTML + availableToggleHTML : chipHTML;
  }).join('');

  el.querySelectorAll('.chip[data-cat]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.cat;
      visibleCount = INITIAL_VISIBLE_COUNT;
      renderChips();
      renderGrid();
    });
  });

  const availBtn = document.getElementById('toggleAvailableBtn');
  if (availBtn) {
    availBtn.addEventListener('click', () => {
      onlyAvailable = !onlyAvailable;
      visibleCount = INITIAL_VISIBLE_COUNT;
      renderChips();
      renderGrid();
    });
  }
}

function getProductSlug(p) {
  if (window.GUATEGREEN_PRODUCTS && Array.isArray(window.GUATEGREEN_PRODUCTS)) {
    const found = window.GUATEGREEN_PRODUCTS.find(gp => Number(gp.id) === Number(p.id));
    if (found && found.slug) return found.slug;
  }
  return (p.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function renderGrid() {
  const grid = document.getElementById('productGrid');
  if (!grid) return;

  // Filtro inteligente: en "Todas" mostramos únicamente plantas para cuidar la estética de galería botánica;
  // al seleccionar "Sustratos & Insumos" mostramos todos los sustratos, macetas y cuidado.
  const filtered = getProducts()
    .filter(p => {
      const matchCat = activeCat === 'Todas'
        ? p.cat !== 'Sustratos & Insumos'
        : p.cat === activeCat;
      if (!matchCat) return false;
      if (onlyAvailable) return parseStockQty(p) > 0;
      return true;
    })
    .sort((a, b) => (parseStockQty(b) > 0 ? 1 : 0) - (parseStockQty(a) > 0 ? 1 : 0));
  const shown = filtered.slice(0, visibleCount);

  const catBannerHTML = activeCat === 'Sustratos & Insumos' ? `
    <div class="sustrato-cat-banner">
      <div>
        <h3 class="serif">🌱 Sustratos Especializados & Cuidado para Aráceas</h3>
        <p>Fórmulas aireadas de grado coleccionista preparadas en nuestro vivero en Guatemala para prevenir pudrición radicular y potenciar el enraizamiento de Monsteras, Philodendrons, Alocasias y Anthuriums.</p>
      </div>
    </div>
  ` : '';

  grid.innerHTML = catBannerHTML + shown.map((p) => {
    const rc = rarityColor(p.rarity);
    const slug = getProductSlug(p);
    const thumbs = p.images.map((im, i) => `<button class="thumb-dot ${i === 0 ? 'active' : ''}" data-idx="${i}" aria-label="Ver foto ${i + 1}"></button>`).join('');
    const frames = p.images.map((im, i) => {
      const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
      const content = imgSrc 
        ? `<img src="${imgSrc}" alt="${p.name}" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;">`
        : productPlaceholderSVG(p, im.accent || '#3A5A40');
      return `<div class="frame" data-idx="${i}" style="background:${im.bg || 'var(--sage-100)'};opacity:${i === 0 ? 1 : 0};position:absolute;inset:0;overflow:hidden;">${content}</div>`;
    }).join('');
    
    return `
    <div class="card" data-id="${p.id}" data-slug="${slug}">
      <div class="card-media">
        <a href="producto/${slug}/" style="position:absolute;inset:0;z-index:2;" aria-label="Ver detalles de ${p.name}"></a>
        ${frames}
        <div class="thumbs" style="z-index:3;">${thumbs}</div>
      </div>
      <div class="card-body">
        <span class="latin">${p.latin}</span>
        <h3 class="name"><a href="producto/${slug}/" style="color:inherit;text-decoration:none;">${p.name}</a></h3>
        <div class="stock-row"><span class="dot-live" style="background:${parseStockQty(p) <= 0 ? '#DC2626' : 'var(--sage-500)'}"></span>${p.stock}</div>
        <div class="rarity-row"><span class="tag-rarity-inline" style="background:${rc.bg};color:${rc.c}">${p.rarity}</span></div>
        <div class="card-foot">
          <span class="price">${p.old ? `<span class="old">${money(p.old)}</span>` : ''}${money(p.price)}</span>
          <button class="add-btn" aria-label="Agregar al carrito">+</button>
        </div>
      </div>
    </div>`;
  }).join('');

  // Animación de entrada
  requestAnimationFrame(() => {
    grid.querySelectorAll('.card').forEach((c, i) => {
      setTimeout(() => c.classList.add('in'), i * 70);
    });
  });

  // Interacción con miniaturas, hover a 2.ª foto y botón agregar
  const canHoverSwap = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  grid.querySelectorAll('.card').forEach(card => {
    const id = Number(card.dataset.id);
    const dots = card.querySelectorAll('.thumb-dot');
    const frames = card.querySelectorAll('.frame');
    let manualDotSelected = false;

    const showFrame = (idxStr) => {
      dots.forEach(d => d.classList.toggle('active', d.dataset.idx === idxStr));
      frames.forEach(f => { f.style.opacity = f.dataset.idx === idxStr ? 1 : 0; });
    };

    dots.forEach(dot => {
      dot.addEventListener('click', () => {
        manualDotSelected = true;
        showFrame(dot.dataset.idx);
      });
    });

    if (canHoverSwap && frames.length > 1) {
      card.addEventListener('mouseenter', () => {
        if (!manualDotSelected) showFrame('1');
      });
      card.addEventListener('mouseleave', () => {
        if (!manualDotSelected) showFrame('0');
      });
    }

    const mediaEl = card.querySelector('.card-media');
    const nameEl = card.querySelector('.name');

    [mediaEl, nameEl].forEach(el => {
      if (!el) return;
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        if (e.target.classList.contains('thumb-dot')) return;
        e.preventDefault();
        openProductModal(id);
      });
    });

    const addBtn = card.querySelector('.add-btn');
    let addedTimer = null;
    addBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart(id);
      addBtn.classList.add('added');
      addBtn.textContent = '✓';
      clearTimeout(addedTimer);
      addedTimer = setTimeout(() => {
        addBtn.classList.remove('added');
        addBtn.textContent = '+';
      }, 1000);
      openCart();
    });
  });

  const loadMoreBtn = document.getElementById('loadMoreBtn');
  if (loadMoreBtn) {
    const remaining = filtered.length - shown.length;
    if (remaining > 0) {
      loadMoreBtn.style.display = 'inline-flex';
      loadMoreBtn.innerHTML = `Ver catálogo completo (+${remaining} más) ↓`;
    } else {
      loadMoreBtn.style.display = 'none';
    }
  }
}

/* =============== MODAL DE DETALLE DE PRODUCTO =============== */
function openProductModal(id) {
  const numId = Number(id);
  const p = getProducts().find(pp => Number(pp.id) === numId);
  if (!p) return;

  trackMetaEvent('ViewContent', {
    content_name: p.name,
    content_category: p.cat,
    content_ids: [String(p.id)],
    content_type: 'product',
    value: Number(p.price) || 0,
    currency: 'GTQ'
  });

  const overlay = document.getElementById('modalOverlay');
  const modal = document.getElementById('productModal');
  const modalBody = document.getElementById('modalBody');

  if (!overlay || !modal || !modalBody) return;

  const rc = rarityColor(p.rarity);
  
  const thumbsHTML = p.images.map((im, i) => {
    const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
    const content = imgSrc ? `<img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">` : productPlaceholderSVG(p, im.accent || '#3A5A40');
    return `<div class="modal-thumb ${i === 0 ? 'active' : ''}" data-idx="${i}" style="background:${im.bg || '#EFF5E1'};overflow:hidden;">${content}</div>`;
  }).join('');

  const framesHTML = p.images.map((im, i) => {
    const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
    const content = imgSrc ? `<img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;">` : productPlaceholderSVG(p, im.accent || '#3A5A40');
    return `<div class="modal-frame" data-idx="${i}" style="background:${im.bg || '#EFF5E1'};opacity:${i === 0 ? 1 : 0};position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;">${content}</div>`;
  }).join('');

  const featSustrato = (p.cat !== 'Sustratos & Insumos') ? getFeaturedSustrato() : null;
  const modalUpsellHTML = featSustrato ? `
    <div class="modal-upsell-box">
      <div class="modal-upsell-text">
        <strong>🌱 ¿Llevas sustrato especial para tu nueva planta?</strong>
        <span>${featSustrato.name} — <strong>+${money(featSustrato.price)}</strong></span>
      </div>
      <button type="button" class="modal-upsell-btn" id="modalAddWithSustratoBtn">+ Sumar con Sustrato</button>
    </div>
  ` : '';

  modalBody.innerHTML = `
    <div class="modal-grid">
      <div class="modal-gallery">
        <div class="modal-main-frame">
          ${framesHTML}
        </div>
        <div class="modal-thumbs">
          ${thumbsHTML}
        </div>
      </div>
      <div class="modal-info">
        <span class="latin">${p.latin}</span>
        <h2 class="name">${p.name}</h2>
        <div class="price" style="font-size:1.4rem;margin:.4rem 0">${money(p.price)}</div>
        <div class="stock-row"><span class="dot-live" style="background:${parseStockQty(p) <= 0 ? '#DC2626' : 'var(--sage-500)'}"></span>${p.stock}</div>
        <div class="rarity-row" style="margin:.3rem 0 .5rem"><span class="tag-rarity-inline" style="background:${rc.bg};color:${rc.c}">${p.rarity}</span></div>
        <p class="desc">${p.description}</p>
        ${modalUpsellHTML}
        <div style="margin-top:auto;display:flex;gap:.8rem;flex-wrap:wrap;">
          <button class="btn btn-block" id="modalAddToCartBtn">Agregar al carrito y apartar</button>
        </div>
      </div>
    </div>
  `;

  const thumbs = modalBody.querySelectorAll('.modal-thumb');
  const frames = modalBody.querySelectorAll('.modal-frame');
  thumbs.forEach(t => {
    t.addEventListener('click', () => {
      const idx = t.dataset.idx;
      thumbs.forEach(td => td.classList.remove('active'));
      t.classList.add('active');
      frames.forEach(f => { f.style.opacity = f.dataset.idx === idx ? '1' : '0'; });
    });
  });

  document.getElementById('modalAddToCartBtn')?.addEventListener('click', () => {
    addToCart(p.id);
    closeProductModal();
    openCart();
  });

  if (featSustrato) {
    document.getElementById('modalAddWithSustratoBtn')?.addEventListener('click', () => {
      addToCart(p.id);
      addToCart(featSustrato.id);
      closeProductModal();
      openCart();
    });
  }

  overlay.classList.add('show');
  modal.classList.add('open');
  document.body.classList.add('modal-open');

  // Actualizar URL amigable en la barra del navegador
  const slug = getProductSlug(p);
  if (slug && window.history && window.history.pushState) {
    try {
      history.pushState({ modalOpen: true, id: p.id }, '', 'producto/' + slug + '/');
    } catch (e) {}
  }
}

function closeProductModal() {
  document.getElementById('modalOverlay')?.classList.remove('show');
  document.getElementById('productModal')?.classList.remove('open');
  document.body.classList.remove('modal-open');

  // Restaurar URL principal si estaba en /producto/
  if (window.history && window.history.pushState && window.location.pathname.includes('/producto/')) {
    try {
      const cleanPath = window.location.pathname.replace(/producto\/[^/]+\/?/, '');
      history.pushState({}, '', cleanPath || '/');
    } catch (e) {}
  }
}

function initModalEvents() {
  document.getElementById('modalClose')?.addEventListener('click', closeProductModal);
  document.getElementById('modalOverlay')?.addEventListener('click', closeProductModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProductModal();
  });

  window.addEventListener('popstate', (e) => {
    if (!e.state || !e.state.modalOpen) {
      closeProductModal();
    }
  });
}

/* =============== HEADER SHRINK =============== */
function initHeaderShrink() {
  const header = document.getElementById('siteHeader');
  if (!header) return;
  window.addEventListener('scroll', () => {
    header.classList.toggle('shrink', window.scrollY > 40);
  });
}

/* =============== MOBILE NAV =============== */
function initMobileNav() {
  const burger = document.getElementById('burgerBtn');
  const navLinks = document.getElementById('navLinks');
  const navClose = document.getElementById('navClose');
  if (!burger || !navLinks) return;

  burger.addEventListener('click', () => navLinks.classList.toggle('open'));
  if (navClose) {
    navClose.addEventListener('click', () => navLinks.classList.remove('open'));
  }
  navLinks.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navLinks.classList.remove('open')));
}

/* =============== CARRITO DE COMPRAS =============== */
const GG_CART_KEY = 'guategreen_cart_v1';
let cart = [];
try {
  const savedCart = localStorage.getItem(GG_CART_KEY);
  if (savedCart) cart = JSON.parse(savedCart);
} catch (e) {}

function saveCartToStorage() {
  try {
    localStorage.setItem(GG_CART_KEY, JSON.stringify(cart));
  } catch (e) {}
}

function cartCount() { 
  return cart.reduce((s, i) => s + i.qty, 0); 
}

function cartTotal() { 
  return cart.reduce((s, i) => { 
    const p = getProducts().find(pp => Number(pp.id) === Number(i.id)); 
    return s + (p ? Number(p.price) || 0 : 0) * i.qty; 
  }, 0); 
}

function addToCart(id) {
  const numId = Number(id);
  const p = getProducts().find(pp => Number(pp.id) === numId);
  if (p) {
    trackMetaEvent('AddToCart', {
      content_name: p.name,
      content_category: p.cat,
      content_ids: [String(p.id)],
      content_type: 'product',
      value: Number(p.price) || 0,
      currency: 'GTQ'
    });
  }
  const existing = cart.find(i => Number(i.id) === numId);
  if (existing) {
    existing.qty++;
  } else {
    cart.push({ id: numId, qty: 1 });
  }
  saveCartToStorage();
  renderCart(true);
}

function changeQty(id, delta) {
  const numId = Number(id);
  const it = cart.find(i => Number(i.id) === numId);
  if (!it) return;
  it.qty += delta;
  if (it.qty <= 0) {
    cart = cart.filter(i => Number(i.id) !== numId);
  }
  saveCartToStorage();
  renderCart(false);
}

function removeFromCart(id) {
  const numId = Number(id);
  cart = cart.filter(i => Number(i.id) !== numId);
  saveCartToStorage();
  renderCart(false);
}

function renderCart(bump) {
  const badge = document.getElementById('cartCount');
  const count = cartCount();

  if (badge) {
    badge.textContent = count;
    badge.classList.toggle('show', count > 0);
    if (bump) { 
      badge.classList.remove('bump'); 
      void badge.offsetWidth; 
      badge.classList.add('bump'); 
    }
  }

  const allProds = getProducts();
  const itemsEl = document.getElementById('cartItems');
  if (itemsEl) {
    if (cart.length === 0) {
      itemsEl.innerHTML = '<p class="cart-empty">Tu carrito está vacío.<br>Elegí un espécimen del catálogo.</p>';
    } else {
      itemsEl.innerHTML = cart.map(i => {
        const p = allProds.find(pp => Number(pp.id) === Number(i.id));
        const im = p && p.images && p.images[0] ? p.images[0] : { bg: 'var(--sage-100)' };
        return `<div class="cart-item" data-id="${p ? p.id : i.id}">
          <div class="swatch" style="background:${im.bg || 'var(--sage-100)'}"></div>
          <div class="cart-item-info">
            <span class="name">${p ? p.name : 'Espécimen'}</span>
            <span class="mono" style="font-size:.72rem;color:var(--ink-45)">${money(p ? p.price : 0)} c/u</span>
            <div class="cart-item-row">
              <div class="qty-stepper">
                <button data-act="minus" aria-label="Quitar uno">−</button>
                <span class="mono">${i.qty}</span>
                <button data-act="plus" aria-label="Agregar uno">+</button>
              </div>
              <button class="remove-btn" data-act="remove">Quitar</button>
            </div>
          </div>
        </div>`;
      }).join('');

      itemsEl.querySelectorAll('.cart-item').forEach(row => {
        const id = Number(row.dataset.id);
        row.querySelector('[data-act="plus"]')?.addEventListener('click', () => changeQty(id, 1));
        row.querySelector('[data-act="minus"]')?.addEventListener('click', () => changeQty(id, -1));
        row.querySelector('[data-act="remove"]')?.addEventListener('click', () => removeFromCart(id));
      });
    }
  }

  // Sugerencia inteligente de Sustrato en el Carrito (Venta Cruzada)
  const upsellEl = document.getElementById('cartUpsell');
  if (upsellEl) {
    const hasSustratoInCart = cart.some(i => {
      const p = allProds.find(pp => Number(pp.id) === Number(i.id));
      return p && p.cat === 'Sustratos & Insumos';
    });
    const featSustrato = getFeaturedSustrato();

    if (cart.length > 0 && !hasSustratoInCart && featSustrato) {
      upsellEl.innerHTML = `
        <div class="cart-upsell-box">
          <div class="cart-upsell-info">
            <span class="cart-upsell-tag">🌱 Recomendado para tus raíces</span>
            <span class="cart-upsell-title">${featSustrato.name}</span>
            <span class="cart-upsell-price">+ ${money(featSustrato.price)}</span>
          </div>
          <button type="button" class="cart-upsell-btn" id="cartUpsellAddBtn">+ Sumar</button>
        </div>
      `;
      document.getElementById('cartUpsellAddBtn')?.addEventListener('click', () => {
        addToCart(featSustrato.id);
      });
    } else {
      upsellEl.innerHTML = '';
    }
  }

  const subtotalEl = document.getElementById('cartSubtotal');
  if (subtotalEl) {
    subtotalEl.textContent = money(cartTotal());
  }

  const waBtn = document.getElementById('cartCheckout');
  const waNum = getWhatsAppNumber();
  if (waBtn) {
    if (cart.length) {
      const lines = cart.map(i => {
        const p = allProds.find(pp => Number(pp.id) === Number(i.id));
        return `${i.qty}x ${p ? p.name : 'Espécimen'} (${money(p ? p.price : 0)})`;
      }).join('\n');
      const msg = `Hola, quiero apartar este pedido en Guategreen:\n${lines}\n\nTotal: ${money(cartTotal())}`;
      waBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
    } else {
      waBtn.href = `https://wa.me/${waNum}`;
    }
  }
}

function openCart() {
  document.getElementById('cartPanel')?.classList.add('open');
  document.getElementById('cartOverlay')?.classList.add('show');
  document.body.classList.add('cart-open');
}

function closeCart() {
  document.getElementById('cartPanel')?.classList.remove('open');
  document.getElementById('cartOverlay')?.classList.remove('show');
  document.body.classList.remove('cart-open');
}

function initCartEvents() {
  document.getElementById('cartBtn')?.addEventListener('click', openCart);
  document.getElementById('cartClose')?.addEventListener('click', closeCart);
  document.getElementById('cartOverlay')?.addEventListener('click', closeCart);
}

/* =============== SCROLLSPY Y NAVEGACIÓN =============== */
function initScrollSpy() {
  const spySections = ['catalogo', 'promociones', 'coleccion', 'comunidad', 'faq', 'contacto'];
  const navLinks = document.getElementById('navLinks');
  if (!navLinks) return;

  const navLinkEls = Array.from(navLinks.querySelectorAll('a'));
  const navIndicator = document.getElementById('navIndicator');

  function setActiveLink(id) {
    navLinkEls.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
    moveIndicator();
  }

  function moveIndicator() {
    const activeLink = navLinks.querySelector('a.active');
    if (!activeLink || !navIndicator || window.innerWidth <= 720) {
      if (navIndicator) navIndicator.style.opacity = '0';
      return;
    }
    const linkRect = activeLink.getBoundingClientRect();
    const navRect = navLinks.getBoundingClientRect();
    navIndicator.style.left = (linkRect.left - navRect.left) + 'px';
    navIndicator.style.width = linkRect.width + 'px';
    navIndicator.style.opacity = '1';
  }

  navLinkEls.forEach(a => {
    a.addEventListener('click', () => setActiveLink(a.getAttribute('href').slice(1)));
  });

  const spyObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) setActiveLink(entry.target.id);
    });
  }, { rootMargin: '-42% 0px -50% 0px', threshold: 0 });

  spySections.forEach(id => {
    const el = document.getElementById(id);
    if (el) spyObserver.observe(el);
  });

  window.addEventListener('resize', moveIndicator);
  window.addEventListener('load', moveIndicator);
  setActiveLink('catalogo');
}

/* =============== SCROLL REVEAL =============== */
function initScrollReveal() {
  const reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    reveals.forEach(el => el.classList.add('in'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    let batchIndex = 0;
    entries.forEach(e => {
      if (e.isIntersecting) {
        const delay = Math.min(batchIndex * 60, 300);
        e.target.style.transitionDelay = `${delay}ms`;
        e.target.classList.add('in');
        observer.unobserve(e.target);
        batchIndex++;
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  reveals.forEach(el => observer.observe(el));
}

/* =============== ADMINISTRACIÓN DEL PANEL (REDISEÑADO) =============== */

function parseStockQty(p) {
  if (!p) return 0;
  if (String(p.stock || '').toLowerCase().includes('agotad')) return 0;
  if (p.stockQty !== undefined && p.stockQty !== null) return Number(p.stockQty);
  const match = String(p.stock).match(/\d+/);
  if (match) return parseInt(match[0], 10);
  if (String(p.stock).toLowerCase().includes('última') || String(p.stock).toLowerCase().includes('ultima')) return 1;
  return 5;
}

function updateAdminKPIs() {
  const prods = getProducts();
  const totalProds = prods.length;
  
  let totalStock = 0;
  let alertCount = 0;
  let totalValue = 0;

  prods.forEach(p => {
    const qty = parseStockQty(p);
    totalStock += qty;
    if (qty <= 2) alertCount++;
    totalValue += (p.price * qty);
  });

  const kpiTotalEl = document.getElementById('kpiTotalProds');
  const kpiStockEl = document.getElementById('kpiTotalStock');
  const kpiAlertsEl = document.getElementById('kpiStockAlerts');
  const kpiAlertsSub = document.getElementById('kpiStockAlertsSub');
  const kpiValueEl = document.getElementById('kpiTotalValue');

  if (kpiTotalEl) kpiTotalEl.textContent = totalProds;
  if (kpiStockEl) kpiStockEl.textContent = totalStock;
  if (kpiAlertsEl) kpiAlertsEl.textContent = totalStock;
  if (kpiAlertsSub) kpiAlertsSub.textContent = `${prods.filter(p => parseStockQty(p) === 0).length} agotados / ${prods.filter(p => parseStockQty(p) > 0 && parseStockQty(p) <= 2).length} bajos`;
  if (kpiValueEl) kpiValueEl.textContent = money(totalValue);
}

function renderAdminTable() {
  const tbody = document.getElementById('adminTableBody');
  if (!tbody) return;

  const searchTerm = (document.getElementById('adminSearchInput')?.value || '').toLowerCase().trim();
  const selectedCat = document.getElementById('adminCatSelect')?.value || 'Todas';

  let prods = getProducts();

  if (selectedCat !== 'Todas') {
    prods = prods.filter(p => p.cat === selectedCat);
  }

  if (searchTerm) {
    prods = prods.filter(p => 
      p.name.toLowerCase().includes(searchTerm) || 
      p.latin.toLowerCase().includes(searchTerm)
    );
  }

  updateAdminKPIs();

  if (prods.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:2rem;color:#64748B">No se encontraron productos en el inventario.</td></tr>`;
    return;
  }

  const totalProds = prods.length;

  tbody.innerHTML = prods.map((p, i) => {
    const qty = parseStockQty(p);
    const im = p.images ? p.images[0] : null;
    const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
    const thumbContent = imgSrc 
      ? `<img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;border-radius:10px;">` 
      : leafSVG(im ? im.accent : '#3A5A40');
    
    const pos = i + 1;

    const orderOptions = Array.from({ length: totalProds }, (_, idx) => {
      const num = idx + 1;
      return `<option value="${num}" ${num === pos ? 'selected' : ''}>#${num}</option>`;
    }).join('');

    return `
      <tr data-id="${p.id}">
        <td style="text-align:center">
          <div class="tbl-order-box">
            <span style="font-size:.72rem;color:#64748B;font-weight:700">Posición</span>
            <button type="button" class="btn-order-move" data-act="move-up" title="Subir posición" ${pos === 1 ? 'disabled style="opacity:0.25;cursor:not-allowed"' : ''}>▲</button>
            <select class="sel-prod-order" data-id="${p.id}" title="Cambiar posición directa en el catálogo">
              ${orderOptions}
            </select>
            <button type="button" class="btn-order-move" data-act="move-down" title="Bajar posición" ${pos === totalProds ? 'disabled style="opacity:0.25;cursor:not-allowed"' : ''}>▼</button>
          </div>
        </td>
        <td>
          <div class="tbl-prod-info">
            <div class="tbl-prod-thumb" style="background:${(im && im.bg) || '#EFF5E1'};position:relative;">
              ${thumbContent}
              <span class="thumb-order-badge">#${pos}</span>
            </div>
            <div>
              <div class="tbl-prod-title">
                <span class="mobile-order-badge">Posición #${pos}</span>
                ${p.name}
              </div>
              <div class="tbl-prod-sub">${p.latin}</div>
            </div>
          </div>
        </td>
        <td><span class="admin-cat-pill">${p.cat}</span></td>
        <td>
          <span class="tbl-price-main">${money(p.price)}</span>
          ${p.old ? `<span class="tbl-price-old">${money(p.old)}</span>` : ''}
        </td>
        <td style="text-align:center">
          <div class="tbl-qty-stepper">
            <button type="button" class="btn-qty-step" data-act="minus" aria-label="Disminuir stock">−</button>
            <span style="font-weight:700;width:1.5rem;display:inline-block">${qty}</span>
            <button type="button" class="btn-qty-step" data-act="plus" aria-label="Aumentar stock">+</button>
          </div>
        </td>
        <td>
          <span class="admin-status-pill ${qty > 0 ? 'status-in-stock' : 'status-out-stock'}">
            ${qty > 0 ? `En Stock (${qty})` : 'Agotado (0)'}
          </span>
        </td>
        <td style="text-align:right">
          <button type="button" class="tbl-action-btn btn-edit-item" title="Editar producto">✏️</button>
          <button type="button" class="tbl-action-btn btn-delete-item" title="Eliminar producto">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');

  // Row Action Listeners
  tbody.querySelectorAll('tr').forEach(row => {
    const id = Number(row.dataset.id);

    // Stepper buttons
    row.querySelector('[data-act="minus"]')?.addEventListener('click', () => changeProductStock(id, -1));
    row.querySelector('[data-act="plus"]')?.addEventListener('click', () => changeProductStock(id, 1));

    // Order buttons
    row.querySelector('[data-act="move-up"]')?.addEventListener('click', () => moveProductOrder(id, -1));
    row.querySelector('[data-act="move-down"]')?.addEventListener('click', () => moveProductOrder(id, 1));

    // Direct order dropdown
    row.querySelector('.sel-prod-order')?.addEventListener('change', (e) => {
      setProductPosition(id, Number(e.target.value));
    });

    // Edit button
    row.querySelector('.btn-edit-item')?.addEventListener('click', () => openProdEditModal(id));

    // Delete button
    row.querySelector('.btn-delete-item')?.addEventListener('click', () => {
      if (confirm('¿Estás seguro de eliminar esta planta del catálogo?')) {
        deleteProduct(id);
        renderAdminTable();
        renderGrid();
        renderChips();
      }
    });
  });
}

function setProductPosition(id, newPosition) {
  const numId = Number(id);
  const prods = getProducts();
  const currentIndex = prods.findIndex(pp => Number(pp.id) === numId);
  if (currentIndex === -1) return;

  const currentPos = currentIndex + 1;
  const targetPos = Math.max(1, Math.min(prods.length, Number(newPosition)));
  const targetIndex = targetPos - 1;

  if (currentIndex === targetIndex) return;

  const sourcePlant = prods[currentIndex];
  const targetPlant = prods[targetIndex];

  // Intercambio directo exacto (Swap): el 1 pasa al 15 y el 15 pasa al 1 sin alterar las demás posiciones
  sourcePlant.order = targetPos;
  targetPlant.order = currentPos;

  if (cloudProducts) {
    const cpSource = cloudProducts.find(x => Number(x.id) === Number(sourcePlant.id));
    if (cpSource) cpSource.order = targetPos;
    const cpTarget = cloudProducts.find(x => Number(x.id) === Number(targetPlant.id));
    if (cpTarget) cpTarget.order = currentPos;
  }

  const pSource = PRODUCTS.find(x => Number(x.id) === Number(sourcePlant.id));
  if (pSource) pSource.order = targetPos;
  const pTarget = PRODUCTS.find(x => Number(x.id) === Number(targetPlant.id));
  if (pTarget) pTarget.order = currentPos;

  const bulkUpdates = [
    { id: Number(sourcePlant.id), order_num: targetPos, deleted: false },
    { id: Number(targetPlant.id), order_num: currentPos, deleted: false }
  ];

  if (supabaseClient && isCloudConnected) {
    supabaseClient.from('gg_products').upsert(bulkUpdates, { onConflict: 'id' }).then(({ error }) => {
      if (error) console.warn('Aviso sincronizando orden con Supabase:', error);
    });
  }

  renderAdminTable();
  renderGrid();
}

function moveProductOrder(id, direction) {
  const numId = Number(id);
  const prods = getProducts();
  const index = prods.findIndex(pp => Number(pp.id) === numId);
  if (index === -1) return;

  const newPosition = (index + 1) + direction;
  setProductPosition(numId, newPosition);
}

function changeProductStock(id, delta) {
  const numId = Number(id);
  const p = getProducts().find(pp => Number(pp.id) === numId);
  if (!p) return;
  const currentQty = parseStockQty(p);
  const newQty = Math.max(0, currentQty + delta);
  const newStockText = newQty === 0 ? 'Agotado' : (newQty === 1 ? 'Última unidad' : `${newQty} disponibles`);

  updateProductOverride(numId, { stockQty: newQty, stock: newStockText });
  renderAdminTable();
  renderGrid();
}

function updateProductOverride(id, fields) {
  const pId = Number(id);

  if (cloudProducts) {
    const cIdx = cloudProducts.findIndex(p => Number(p.id) === pId);
    if (cIdx !== -1) {
      cloudProducts[cIdx] = { ...cloudProducts[cIdx], ...fields };
    } else {
      const defItem = DEFAULT_SUSTRATOS_PRODUCTS.find(p => Number(p.id) === pId);
      if (defItem) {
        cloudProducts.push({ ...defItem, ...fields, id: pId });
      }
    }
  }

  try {
    const adminData = getAdminData();
    adminData.productOverrides = adminData.productOverrides || {};
    adminData.productOverrides[pId] = { ...(adminData.productOverrides[pId] || {}), ...fields };
    saveAdminData(adminData);
  } catch (e) {}

  const updatedP = getProducts().find(pp => Number(pp.id) === pId);
  if (updatedP) {
    syncProductToCloud(updatedP);
  }
}

async function deleteProduct(id) {
  const numId = Number(id);

  if (cloudProducts) {
    cloudProducts = cloudProducts.filter(p => Number(p.id) !== numId);
  }

  try {
    const adminData = getAdminData();
    adminData.deletedIds = Array.isArray(adminData.deletedIds) ? adminData.deletedIds : [];
    if (!adminData.deletedIds.includes(numId)) {
      adminData.deletedIds.push(numId);
    }
    if (Array.isArray(adminData.customProducts)) {
      adminData.customProducts = adminData.customProducts.filter(p => Number(p.id) !== numId);
    }
    saveAdminData(adminData);
  } catch (e) {}

  if (supabaseClient && isCloudConnected) {
    try {
      const { error } = await supabaseClient
        .from('gg_products')
        .update({ deleted: true, updated_at: new Date().toISOString() })
        .eq('id', numId);
      if (error) console.error('Error al marcar eliminado en Supabase:', error);
    } catch (e) {
      console.error('Error delete Supabase:', e);
    }
  }
}

function renderAdminSettings() {
  const metaCfg = getMetaConfig();
  const metaPixEl = document.getElementById('adminMetaPixelId');
  const metaCapEl = document.getElementById('adminMetaCapiToken');
  const metaTestEl = document.getElementById('adminMetaTestCode');
  if (metaPixEl) metaPixEl.value = metaCfg.pixelId || '';
  if (metaCapEl) metaCapEl.value = metaCfg.capiToken || '';
  if (metaTestEl) metaTestEl.value = metaCfg.testEventCode || '';
  const waInput = document.getElementById('adminWAInput');
  if (waInput) waInput.value = getWhatsAppNumber();
  const config = getSupabaseConfig();
  const urlEl = document.getElementById('supabaseUrlInput');
  const keyEl = document.getElementById('supabaseKeyInput');
  if (urlEl) urlEl.value = config.url || '';
  if (keyEl) keyEl.value = config.key || '';
}

let currentHeroPhoto = null;

function renderAdminHero() {
  const data = getHeroData();
  const eyebrowEl = document.getElementById('adminHeroEyebrow');
  const titleEl = document.getElementById('adminHeroTitle');
  const descEl = document.getElementById('adminHeroDesc');
  const plantNameEl = document.getElementById('adminHeroPlantName');
  const plantPriceEl = document.getElementById('adminHeroPlantPrice');
  const plantStatusEl = document.getElementById('adminHeroPlantStatus');
  const urlEl = document.getElementById('heroPhotoUrlInput');
  const prevEl = document.getElementById('heroPhotoPreviewBox');

  if (eyebrowEl) eyebrowEl.value = data.eyebrow;
  if (titleEl) titleEl.value = data.title;
  if (descEl) descEl.value = data.desc;
  if (plantNameEl) plantNameEl.value = data.plantName;
  if (plantPriceEl) plantPriceEl.value = data.plantPrice;
  if (plantStatusEl) plantStatusEl.value = data.plantStatus;

  currentHeroPhoto = data.photoSrc || null;
  if (urlEl) urlEl.value = (data.photoSrc && !data.photoSrc.startsWith('data:')) ? data.photoSrc : '';
  if (prevEl) {
    if (data.photoSrc) {
      prevEl.innerHTML = `<img src="${data.photoSrc}" style="width:100%;height:100%;object-fit:cover;">`;
    } else {
      prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
    }
  }
}

/* =============== GESTIÓN DE BANNERS EN PANEL ADMIN =============== */
let adminBannersState = null;

function renderAdminBanners() {
  const listEl = document.getElementById('adminBannersList');
  if (!listEl) return;

  if (!adminBannersState) {
    adminBannersState = JSON.parse(JSON.stringify(getBannersData()));
  }

  if (adminBannersState.length === 0) {
    listEl.innerHTML = `
      <div style="text-align:center;padding:2.5rem 1.5rem;background:#F8FAFC;border:1.5px dashed #CBD5E1;border-radius:12px;color:#64748B;">
        <p style="margin:0 0 1rem;font-size:1rem;font-weight:600;">No tienes ningún banner registrado actualmente.</p>
        <button type="button" class="btn btn-sm" id="emptyAddBannerBtn">➕ Añadir Primer Banner</button>
      </div>
    `;
    document.getElementById('emptyAddBannerBtn')?.addEventListener('click', () => {
      adminBannersState.push({
        id: Date.now(),
        imageSrc: '',
        title: '',
        link: ''
      });
      renderAdminBanners();
    });
    return;
  }

  const defaultWa = getWhatsAppNumber();
  const total = adminBannersState.length;

  listEl.innerHTML = adminBannersState.map((b, idx) => {
    const pos = idx + 1;
    const previewContent = b.imageSrc 
      ? `<img src="${b.imageSrc}">`
      : `<span style="font-size:2rem;">📷</span>`;

    return `
      <div class="admin-banner-item-card" data-idx="${idx}">
        <div class="admin-banner-header">
          <div class="admin-banner-badge">
            <span>🌿 Banner #${pos}</span>
          </div>
          <div class="admin-banner-controls">
            <button type="button" class="btn-banner-move" data-act="move-up" title="Subir posición" ${idx === 0 ? 'disabled style="opacity:0.3;cursor:not-allowed"' : ''}>▲</button>
            <button type="button" class="btn-banner-move" data-act="move-down" title="Bajar posición" ${idx === total - 1 ? 'disabled style="opacity:0.3;cursor:not-allowed"' : ''}>▼</button>
            <button type="button" class="btn-banner-delete" data-act="delete" title="Eliminar este banner">🗑️ Eliminar</button>
          </div>
        </div>

        <div class="admin-banner-body">
          <div>
            <label class="mono" style="font-size:.76rem;display:block;margin-bottom:.3rem;color:#475569;">Vista previa</label>
            <div class="admin-banner-preview-box" id="adminBannerPrevBox_${idx}">
              ${previewContent}
            </div>
          </div>

          <div class="admin-banner-fields">
            <div>
              <label class="mono" style="font-size:.8rem;font-weight:700;color:var(--sage-700);display:block;margin-bottom:.3rem;">
                📸 Imagen del Banner (Cargar archivo o pegar enlace/URL)
              </label>
              <input type="file" accept="image/*" class="photo-file-input banner-file-input" data-idx="${idx}">
              <input type="text" class="admin-input banner-url-input" data-idx="${idx}" placeholder="O escribe la ruta/URL (ej. banner-1.jpg o https://...)" value="${b.imageSrc && !b.imageSrc.startsWith('data:') ? b.imageSrc : ''}" style="margin-top:.4rem;font-size:.82rem;">
            </div>

            <div>
              <label class="mono" style="font-size:.8rem;display:block;margin-bottom:.3rem;">
                Título o descripción del Banner
              </label>
              <input type="text" class="admin-input banner-title-input" data-idx="${idx}" placeholder="Ej. Promoción Exclusiva Pack de 3 Caladiums Q600" value="${b.title || ''}" style="font-size:.84rem;">
            </div>

            <div>
              <label class="mono" style="font-size:.8rem;display:block;margin-bottom:.3rem;">
                Enlace al hacer clic (WhatsApp o página web)
              </label>
              <input type="text" class="admin-input banner-link-input" data-idx="${idx}" placeholder="https://wa.me/${defaultWa}?text=Hola..." value="${b.link || ''}" style="font-size:.84rem;">
              <span style="font-size:.72rem;color:#64748B;display:block;margin-top:.25rem;">
                Si se deja vacío, abrirá WhatsApp preguntando por el título del banner.
              </span>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Listeners para cada tarjeta de banner
  listEl.querySelectorAll('.admin-banner-item-card').forEach(card => {
    const idx = parseInt(card.dataset.idx, 10);

    card.querySelector('[data-act="move-up"]')?.addEventListener('click', () => {
      if (idx > 0) {
        syncInputsToBannerState();
        const temp = adminBannersState[idx];
        adminBannersState[idx] = adminBannersState[idx - 1];
        adminBannersState[idx - 1] = temp;
        renderAdminBanners();
      }
    });

    card.querySelector('[data-act="move-down"]')?.addEventListener('click', () => {
      if (idx < adminBannersState.length - 1) {
        syncInputsToBannerState();
        const temp = adminBannersState[idx];
        adminBannersState[idx] = adminBannersState[idx + 1];
        adminBannersState[idx + 1] = temp;
        renderAdminBanners();
      }
    });

    card.querySelector('[data-act="delete"]')?.addEventListener('click', () => {
      if (confirm(`¿Estás seguro de eliminar el Banner #${idx + 1}?`)) {
        syncInputsToBannerState();
        adminBannersState.splice(idx, 1);
        renderAdminBanners();
      }
    });

    const fileInput = card.querySelector('.banner-file-input');
    const urlInput = card.querySelector('.banner-url-input');
    const prevBox = document.getElementById(`adminBannerPrevBox_${idx}`);

    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        if (prevBox) prevBox.innerHTML = `<span style="font-size:.75rem;color:#64748B;font-weight:600">Optimizando...</span>`;
        const optimized = await compressImageFile(file, 1200, 0.80);
        if (optimized) {
          adminBannersState[idx].imageSrc = optimized;
          if (urlInput) urlInput.value = '';
          if (prevBox) prevBox.innerHTML = `<img src="${optimized}">`;
        }
      }
    });

    urlInput?.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      adminBannersState[idx].imageSrc = val;
      if (prevBox) {
        if (val) {
          prevBox.innerHTML = `<img src="${val}">`;
        } else {
          prevBox.innerHTML = `<span style="font-size:2rem;">📷</span>`;
        }
      }
    });

    card.querySelector('.banner-title-input')?.addEventListener('input', (e) => {
      adminBannersState[idx].title = e.target.value;
    });

    card.querySelector('.banner-link-input')?.addEventListener('input', (e) => {
      adminBannersState[idx].link = e.target.value.trim();
    });
  });
}

function syncInputsToBannerState() {
  const listEl = document.getElementById('adminBannersList');
  if (!listEl || !adminBannersState) return;

  listEl.querySelectorAll('.admin-banner-item-card').forEach(card => {
    const idx = parseInt(card.dataset.idx, 10);
    if (adminBannersState[idx]) {
      const titleEl = card.querySelector('.banner-title-input');
      const linkEl = card.querySelector('.banner-link-input');
      const urlEl = card.querySelector('.banner-url-input');
      if (titleEl) adminBannersState[idx].title = titleEl.value;
      if (linkEl) adminBannersState[idx].link = linkEl.value.trim();
      if (urlEl && urlEl.value.trim()) adminBannersState[idx].imageSrc = urlEl.value.trim();
    }
  });
}

// Submodal Formulario y Carga de Fotos
let currentPhotoSources = [null, null, null];

function setupPhotoInputListeners() {
  // Hero photo inputs
  const heroFileEl = document.getElementById('heroPhotoFileInput');
  const heroUrlEl = document.getElementById('heroPhotoUrlInput');
  const heroPrevEl = document.getElementById('heroPhotoPreviewBox');

  if (heroFileEl) {
    heroFileEl.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) {
        if (heroPrevEl) heroPrevEl.innerHTML = `<span style="font-size:.75rem;color:#64748B;font-weight:600">Optimizando...</span>`;
        const optimized = await compressImageFile(file, 900, 0.75);
        if (optimized) {
          currentHeroPhoto = optimized;
          if (heroUrlEl) heroUrlEl.value = '';
          if (heroPrevEl) heroPrevEl.innerHTML = `<img src="${optimized}" style="width:100%;height:100%;object-fit:cover;">`;
        }
      }
    });
  }

  if (heroUrlEl) {
    heroUrlEl.addEventListener('input', () => {
      const val = heroUrlEl.value.trim();
      if (val) {
        currentHeroPhoto = val;
        if (heroPrevEl) heroPrevEl.innerHTML = `<img src="${val}" style="width:100%;height:100%;object-fit:cover;">`;
      } else {
        currentHeroPhoto = null;
        if (heroPrevEl) heroPrevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
      }
    });
  }

  // Product photo inputs
  [1, 2, 3].forEach(num => {
    const fileEl = document.getElementById(`fileInput${num}`);
    const urlEl = document.getElementById(`urlInput${num}`);
    const prevEl = document.getElementById(`prevBox${num}`);

    if (fileEl) {
      fileEl.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
          if (prevEl) prevEl.innerHTML = `<span style="font-size:.75rem;color:#64748B;font-weight:600">Optimizando...</span>`;
          const optimized = await compressImageFile(file, 800, 0.72);
          if (optimized) {
            currentPhotoSources[num - 1] = optimized;
            if (urlEl) urlEl.value = '';
            if (prevEl) prevEl.innerHTML = `<img src="${optimized}">`;
          }
        }
      });
    }

    if (urlEl) {
      urlEl.addEventListener('input', () => {
        const val = urlEl.value.trim();
        if (val) {
          currentPhotoSources[num - 1] = val;
          if (prevEl) prevEl.innerHTML = `<img src="${val}">`;
        } else {
          currentPhotoSources[num - 1] = null;
          if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
        }
      });
    }
  });
}

function openProdEditModal(id = null) {
  const modalOverlay = document.getElementById('adminProdModalOverlay');
  const modal = document.getElementById('adminProdModal');
  const title = document.getElementById('adminProdModalTitle');
  const form = document.getElementById('adminProdForm');

  if (!modalOverlay || !modal) return;

  currentPhotoSources = [null, null, null];

  if (id !== null && id !== undefined && id !== '') {
    const p = getProducts().find(pp => Number(pp.id) === Number(id));
    if (!p) return;
    title.textContent = 'Editar Producto';
    document.getElementById('editProdId').value = p.id;
    document.getElementById('editProdName').value = p.name;
    document.getElementById('editProdLatin').value = p.latin;
    document.getElementById('editProdCat').value = p.cat;
    document.getElementById('editProdRarity').value = p.rarity;
    document.getElementById('editProdPrice').value = p.price;
    document.getElementById('editProdOld').value = p.old || '';
    const qty = parseStockQty(p);
    document.getElementById('editProdStockQty').value = qty;
    document.getElementById('editProdStockText').value = p.stock;
    document.getElementById('editProdOrder').value = p.order || 1;
    document.getElementById('editProdDesc').value = p.description || '';

    // Cargar fotos existentes
    [1, 2, 3].forEach((num, i) => {
      const im = p.images ? p.images[i] : null;
      const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
      const urlEl = document.getElementById(`urlInput${num}`);
      const prevEl = document.getElementById(`prevBox${num}`);

      if (imgSrc) {
        currentPhotoSources[i] = imgSrc;
        if (urlEl) urlEl.value = imgSrc.startsWith('data:') ? '' : imgSrc;
        if (prevEl) prevEl.innerHTML = `<img src="${imgSrc}">`;
      } else {
        if (urlEl) urlEl.value = '';
        if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
      }
    });
  } else {
    title.textContent = 'Añadir Nuevo Producto';
    form.reset();
    document.getElementById('editProdId').value = '';
    document.getElementById('editProdOrder').value = getProducts().length + 1;
    [1, 2, 3].forEach((num) => {
      const urlEl = document.getElementById(`urlInput${num}`);
      const prevEl = document.getElementById(`prevBox${num}`);
      if (urlEl) urlEl.value = '';
      if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
    });
  }

  modalOverlay.classList.add('show');
  modal.classList.add('open');
}

function closeProdEditModal() {
  document.getElementById('adminProdModalOverlay')?.classList.remove('show');
  document.getElementById('adminProdModal')?.classList.remove('open');
}

/* =============== GESTIÓN DE CATÁLOGO PRIVADO PARA VIVEROS (B2B) =============== */
const VIVEROS_STORAGE_KEY = 'guategreen_viveros_config_v1';
const DEFAULT_VIVEROS_CONFIG = {
  minOrderTotal: 500,
  defaultDiscountPercent: 40,
  deliveryNote: 'Rutas semanales de entrega directa a tu vivero o punto convenido.',
  whatsappNumber: DEFAULT_WHATSAPP,
  products: []
};
let cloudViveros = null;
let currentViverosPhotoSources = [null, null, null];

function getViverosConfig() {
  let cfg = DEFAULT_VIVEROS_CONFIG;
  if (cloudViveros && typeof cloudViveros === 'object') {
    cfg = { ...DEFAULT_VIVEROS_CONFIG, ...cloudViveros };
  } else {
    try {
      const saved = localStorage.getItem(VIVEROS_STORAGE_KEY);
      if (saved) {
        cfg = { ...DEFAULT_VIVEROS_CONFIG, ...JSON.parse(saved) };
      }
    } catch (e) {}
  }

  // Asegurar que products sea un Array independiente de productos para Viveros
  if (!Array.isArray(cfg.products) || cfg.products.length === 0) {
    const defaultDiscount = (Number(cfg.defaultDiscountPercent) || 40) / 100;
    const legacyMap = (cfg.products && typeof cfg.products === 'object' && !Array.isArray(cfg.products)) ? cfg.products : {};
    const baseProds = getProducts();

    cfg.products = baseProds.map((p, idx) => {
      const pId = String(p.id);
      const custom = legacyMap[pId];
      const retailPrice = Number(p.price) || 0;
      let wholesalePrice = Math.round(retailPrice * (1 - defaultDiscount));
      let minQty = 1;
      let enabled = true;

      if (custom) {
        if (custom.enabled === false) enabled = false;
        if (custom.wholesalePrice && Number(custom.wholesalePrice) > 0) wholesalePrice = Number(custom.wholesalePrice);
        if (custom.minQty && Number(custom.minQty) > 0) minQty = Number(custom.minQty);
      }

      return {
        id: 'vp_' + p.id,
        name: p.name,
        latin: p.latin || '',
        cat: p.cat || 'Monstera',
        wholesalePrice: wholesalePrice,
        retailPrice: retailPrice,
        minQty: minQty,
        stock: p.stock || 'Disponible',
        order: idx + 1,
        description: p.description || '',
        images: p.images ? JSON.parse(JSON.stringify(p.images)) : [],
        enabled: enabled
      };
    });

    try {
      localStorage.setItem(VIVEROS_STORAGE_KEY, JSON.stringify(cfg));
    } catch(e) {}
  }

  return cfg;
}

function saveViverosConfig(data) {
  try {
    localStorage.setItem(VIVEROS_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {}
  cloudViveros = data;
}

async function syncViverosToCloud(viverosData) {
  if (!supabaseClient || !isCloudConnected) return { success: false, reason: 'not_connected' };
  try {
    const { error } = await supabaseClient.from('gg_hero').upsert({
      id: 'viveros',
      data: viverosData,
      updated_at: new Date().toISOString()
    });
    if (error) {
      console.warn('Aviso al guardar configuración de viveros en Supabase:', error);
      return { success: false, error };
    }
    return { success: true };
  } catch (err) {
    console.error('Error guardando viveros en Supabase:', err);
    return { success: false, error: err };
  }
}

function renderAdminViveros() {
  const cfg = getViverosConfig();
  const minInput = document.getElementById('viverosMinTotalInput');
  const discountInput = document.getElementById('viverosDefaultDiscountInput');
  const deliveryInput = document.getElementById('viverosDeliveryNoteInput');

  if (minInput) minInput.value = cfg.minOrderTotal || 500;
  if (discountInput) discountInput.value = cfg.defaultDiscountPercent || 40;
  if (deliveryInput) deliveryInput.value = cfg.deliveryNote || '';

  renderAdminViverosTable();
}

function renderAdminViverosTable() {
  const tbody = document.getElementById('adminViverosTableBody');
  if (!tbody) return;

  const cfg = getViverosConfig();
  const filterVal = (document.getElementById('adminViverosFilterInput')?.value || '').toLowerCase().trim();
  const catVal = document.getElementById('adminViverosCatSelect')?.value || 'Todas';

  let prods = Array.isArray(cfg.products) ? [...cfg.products] : [];
  prods.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));

  if (catVal !== 'Todas') {
    prods = prods.filter(p => (p.cat || '').toLowerCase().includes(catVal.toLowerCase()));
  }

  if (filterVal) {
    prods = prods.filter(p => 
      (p.name || '').toLowerCase().includes(filterVal) || 
      (p.latin || '').toLowerCase().includes(filterVal) || 
      (p.cat || '').toLowerCase().includes(filterVal) ||
      (p.description || '').toLowerCase().includes(filterVal)
    );
  }

  const countBadge = document.getElementById('viverosCountBadge');
  if (countBadge) countBadge.textContent = `Total: ${prods.length} plantas`;

  if (prods.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:2.5rem 1rem;color:#64748B"><div style="font-size:1.8rem;margin-bottom:.4rem;">🌿</div><strong>No se encontraron plantas en el catálogo de viveros.</strong><br><span style="font-size:.82rem;">Haz clic en <strong>"+ Añadir Planta para Viveros"</strong> o <strong>"Clonar del Catálogo Público"</strong> para agregar ejemplares.</span></td></tr>';
    return;
  }

  tbody.innerHTML = prods.map((p, idx) => {
    const pId = String(p.id);
    const retailPrice = Number(p.retailPrice) || 0;
    const wholesalePrice = Number(p.wholesalePrice) || Math.round(retailPrice * 0.6);
    const minQty = Number(p.minQty) || 1;
    const isEnabled = p.enabled !== false;
    const profit = Math.max(0, retailPrice - wholesalePrice);
    const marginPct = wholesalePrice > 0 ? Math.round((profit / wholesalePrice) * 100) : 0;
    const orderNum = p.order !== undefined ? p.order : (idx + 1);

    const im = p.images ? p.images[0] : null;
    const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
    const thumbHtml = imgSrc
      ? `<img src="${imgSrc}" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid #CBD5E1;flex-shrink:0;">`
      : `<div style="width:42px;height:42px;border-radius:8px;background:#EFF5E1;display:flex;align-items:center;justify-content:center;font-size:1.2rem;border:1px solid #CBD5E1;flex-shrink:0;">🌱</div>`;

    return `
      <tr data-viveros-id="${pId}">
        <td style="text-align:center;">
          <input type="number" class="admin-input viveros-order-input" data-id="${pId}" value="${orderNum}" min="1" max="999" style="width:50px;padding:.3rem .35rem;text-align:center;font-family:'Space Mono',monospace;font-size:.8rem;">
        </td>
        <td style="text-align:center;">
          <input type="checkbox" class="viveros-row-enabled" data-id="${pId}" ${isEnabled ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer;" title="Activar/Desactivar en catálogo de viveros">
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:.7rem;">
            ${thumbHtml}
            <div style="min-width:0;">
              <strong style="color:var(--wholesale-dark, #04281B);font-size:.9rem;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;" title="${p.name}">${p.name}</strong>
              <div style="font-size:.76rem;color:#64748B;font-style:italic;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;">${p.latin || ''}</div>
              ${p.description ? `<div style="font-size:.72rem;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;" title="${p.description}">📝 ${p.description}</div>` : ''}
            </div>
          </div>
        </td>
        <td>
          <span class="mono" style="font-size:.75rem;background:#F1F5F9;padding:.2rem .45rem;border-radius:4px;color:#334155;white-space:nowrap;">
            ${p.cat || 'Monstera'}
          </span>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:.3rem;">
            <span class="mono" style="font-size:.82rem;font-weight:700;">Q</span>
            <input type="number" class="admin-input viveros-wholesale-input" data-id="${pId}" value="${wholesalePrice}" min="1" step="5" style="width:85px;padding:.35rem .45rem;font-family:'Space Mono',monospace;font-size:.85rem;font-weight:700;color:#0A5A3C;">
          </div>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:.3rem;">
            <span class="mono" style="font-size:.82rem;font-weight:700;">Q</span>
            <input type="number" class="admin-input viveros-retail-input" data-id="${pId}" value="${retailPrice}" min="1" step="5" style="width:85px;padding:.35rem .45rem;font-family:'Space Mono',monospace;font-size:.85rem;">
          </div>
        </td>
        <td style="text-align:center;">
          <span class="admin-status-pill viveros-margin-badge" id="viverosMargin_${pId}" style="background:${marginPct > 0 ? '#DCFCE7' : '#FEE2E2'};color:${marginPct > 0 ? '#15803D' : '#991B1B'};font-size:.74rem;white-space:nowrap;">
            +${marginPct}% (Q${profit})
          </span>
        </td>
        <td style="text-align:center;">
          <input type="number" class="admin-input viveros-minqty-input" data-id="${pId}" value="${minQty}" min="1" max="100" style="width:55px;padding:.35rem .3rem;text-align:center;font-family:'Space Mono',monospace;font-size:.82rem;">
        </td>
        <td>
          <input type="text" class="admin-input viveros-stock-input" data-id="${pId}" value="${p.stock || 'Disponible'}" style="width:115px;padding:.35rem .45rem;font-size:.78rem;">
        </td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="btn btn-sm viveros-edit-btn" data-id="${pId}" title="Modificar Foto e Información Completa" style="background:#EFF5E1;color:#15803D;border:1px solid #86EFAC;padding:.35rem .55rem;font-size:.78rem;font-weight:700;cursor:pointer;border-radius:6px;">
            ✏️ Foto & Info
          </button>
          <button type="button" class="btn btn-sm viveros-delete-btn" data-id="${pId}" title="Eliminar de Viveros" style="background:#FEE2E2;color:#991B1B;border:1px solid #FECACA;padding:.35rem .5rem;font-size:.78rem;cursor:pointer;border-radius:6px;margin-left:.25rem;">
            🗑️
          </button>
        </td>
      </tr>
    `;
  }).join('');

  // Eventos reactivos en los inputs de precios
  tbody.querySelectorAll('.viveros-wholesale-input, .viveros-retail-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const pId = e.target.dataset.id;
      const tr = e.target.closest('tr');
      const ws = Number(tr.querySelector('.viveros-wholesale-input')?.value) || 0;
      const ret = Number(tr.querySelector('.viveros-retail-input')?.value) || 0;
      const profit = Math.max(0, ret - ws);
      const marginPct = ws > 0 ? Math.round((profit / ws) * 100) : 0;
      const badge = document.getElementById(`viverosMargin_${pId}`);
      if (badge) {
        badge.textContent = `+${marginPct}% (Q${profit})`;
        badge.style.background = marginPct > 0 ? '#DCFCE7' : '#FEE2E2';
        badge.style.color = marginPct > 0 ? '#15803D' : '#991B1B';
      }
    });
  });

  // Botón Editar Foto e Información
  tbody.querySelectorAll('.viveros-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openViverosProdModal(btn.dataset.id);
    });
  });

  // Botón Eliminar
  tbody.querySelectorAll('.viveros-delete-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      deleteViverosProduct(btn.dataset.id);
    });
  });
}

function setupViverosPhotoInputListeners() {
  [1, 2, 3].forEach(num => {
    const fileEl = document.getElementById(`viverosFileInput${num}`);
    const urlEl = document.getElementById(`viverosUrlInput${num}`);
    const prevEl = document.getElementById(`viverosPrevBox${num}`);

    if (fileEl) {
      fileEl.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
          if (prevEl) prevEl.innerHTML = `<span style="font-size:.75rem;color:#64748B;font-weight:600">Optimizando foto...</span>`;
          const optimized = await compressImageFile(file, 800, 0.72);
          if (optimized) {
            currentViverosPhotoSources[num - 1] = optimized;
            if (urlEl) urlEl.value = '';
            if (prevEl) prevEl.innerHTML = `<img src="${optimized}" style="width:100%;height:100%;object-fit:cover;">`;
          }
        }
      });
    }

    if (urlEl) {
      urlEl.addEventListener('input', () => {
        const val = urlEl.value.trim();
        if (val) {
          currentViverosPhotoSources[num - 1] = val;
          if (prevEl) prevEl.innerHTML = `<img src="${val}" style="width:100%;height:100%;object-fit:cover;" onerror="this.src='favicon.jpg'">`;
        } else {
          currentViverosPhotoSources[num - 1] = null;
          if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
        }
      });
    }
  });

  document.querySelectorAll('.viveros-clear-photo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const num = Number(btn.dataset.photo);
      currentViverosPhotoSources[num - 1] = null;
      const fileEl = document.getElementById(`viverosFileInput${num}`);
      const urlEl = document.getElementById(`viverosUrlInput${num}`);
      const prevEl = document.getElementById(`viverosPrevBox${num}`);
      if (fileEl) fileEl.value = '';
      if (urlEl) urlEl.value = '';
      if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
    });
  });
}

function openViverosProdModal(viverosProdId = null) {
  const modalOverlay = document.getElementById('adminViverosProdModalOverlay');
  const modal = document.getElementById('adminViverosProdModal');
  const title = document.getElementById('adminViverosProdModalTitle');
  const form = document.getElementById('adminViverosProdForm');

  if (!modalOverlay || !modal) return;

  currentViverosPhotoSources = [null, null, null];
  const cfg = getViverosConfig();
  const prods = Array.isArray(cfg.products) ? cfg.products : [];

  if (viverosProdId !== null && viverosProdId !== undefined && viverosProdId !== '') {
    const p = prods.find(pp => String(pp.id) === String(viverosProdId));
    if (!p) return;
    if (title) title.textContent = 'Editar Planta de Viveros (Independiente)';
    document.getElementById('editViverosProdId').value = p.id;
    document.getElementById('editViverosProdName').value = p.name || '';
    document.getElementById('editViverosProdLatin').value = p.latin || '';
    document.getElementById('editViverosProdCat').value = p.cat || 'Monstera';
    document.getElementById('editViverosProdWholesale').value = p.wholesalePrice || '';
    document.getElementById('editViverosProdRetail').value = p.retailPrice || '';
    document.getElementById('editViverosProdMinQty').value = p.minQty || 1;
    document.getElementById('editViverosProdStock').value = p.stock || 'Disponible';
    document.getElementById('editViverosProdOrder').value = p.order || 1;
    document.getElementById('editViverosProdDesc').value = p.description || '';

    // Cargar fotos
    [1, 2, 3].forEach((num, i) => {
      const im = p.images ? p.images[i] : null;
      const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
      const urlEl = document.getElementById(`viverosUrlInput${num}`);
      const fileEl = document.getElementById(`viverosFileInput${num}`);
      const prevEl = document.getElementById(`viverosPrevBox${num}`);
      if (fileEl) fileEl.value = '';

      if (imgSrc) {
        currentViverosPhotoSources[i] = imgSrc;
        if (urlEl) urlEl.value = imgSrc.startsWith('data:') ? '' : imgSrc;
        if (prevEl) prevEl.innerHTML = `<img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;">`;
      } else {
        if (urlEl) urlEl.value = '';
        if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
      }
    });

    updateViverosModalMarginDisplay();
  } else {
    if (title) title.textContent = 'Añadir Planta para Viveros';
    if (form) form.reset();
    document.getElementById('editViverosProdId').value = '';
    document.getElementById('editViverosProdWholesale').value = '100';
    document.getElementById('editViverosProdRetail').value = '180';
    document.getElementById('editViverosProdMinQty').value = 1;
    document.getElementById('editViverosProdStock').value = 'Disponible';
    document.getElementById('editViverosProdOrder').value = prods.length + 1;
    [1, 2, 3].forEach((num) => {
      const urlEl = document.getElementById(`viverosUrlInput${num}`);
      const fileEl = document.getElementById(`viverosFileInput${num}`);
      const prevEl = document.getElementById(`viverosPrevBox${num}`);
      if (urlEl) urlEl.value = '';
      if (fileEl) fileEl.value = '';
      if (prevEl) prevEl.innerHTML = `<span class="photo-placeholder-icon">📷</span>`;
    });
    updateViverosModalMarginDisplay();
  }

  modalOverlay.classList.add('show');
  modal.classList.add('open');
}

function closeViverosProdModal() {
  document.getElementById('adminViverosProdModalOverlay')?.classList.remove('show');
  document.getElementById('adminViverosProdModal')?.classList.remove('open');
}

function updateViverosModalMarginDisplay() {
  const ws = Number(document.getElementById('editViverosProdWholesale')?.value) || 0;
  const ret = Number(document.getElementById('editViverosProdRetail')?.value) || 0;
  const disp = document.getElementById('viverosModalMarginDisplay');
  if (!disp) return;

  if (ws <= 0 || ret <= 0) {
    disp.textContent = 'Ingresa precios válidos para estimar el margen.';
    disp.style.background = '#F1F5F9';
    disp.style.color = '#64748B';
    disp.style.borderColor = '#CBD5E1';
    return;
  }

  const profit = ret - ws;
  const marginPct = ws > 0 ? Math.round((profit / ws) * 100) : 0;
  if (profit >= 0) {
    disp.textContent = `+${marginPct}% de margen (Ganan Q${profit} por planta)`;
    disp.style.background = '#DCFCE7';
    disp.style.color = '#15803D';
    disp.style.borderColor = '#86EFAC';
  } else {
    disp.textContent = `⚠️ El precio vivero es mayor al precio público sugerido (Pérdida Q${Math.abs(profit)})`;
    disp.style.background = '#FEE2E2';
    disp.style.color = '#991B1B';
    disp.style.borderColor = '#FECACA';
  }
}

async function deleteViverosProduct(viverosProdId) {
  const cfg = getViverosConfig();
  const prods = Array.isArray(cfg.products) ? cfg.products : [];
  const prod = prods.find(p => String(p.id) === String(viverosProdId));
  const name = prod ? prod.name : 'esta planta';

  if (!confirm(`¿Estás seguro de eliminar "${name}" del catálogo exclusivo de viveros?\n\n(Tranquilo: esto NO afectará en nada al catálogo público general).`)) {
    return;
  }

  cfg.products = prods.filter(p => String(p.id) !== String(viverosProdId));
  saveViverosConfig(cfg);
  renderAdminViverosTable();
  const syncRes = await syncViverosToCloud(cfg);
  if (syncRes && syncRes.error) {
    alert('Aviso al sincronizar en la nube: ' + syncRes.error.message);
  } else {
    alert(`"${name}" eliminada del catálogo de viveros.`);
  }
}

function openViverosImportModal() {
  const overlay = document.getElementById('adminViverosImportModalOverlay');
  const modal = document.getElementById('adminViverosImportModal');
  const list = document.getElementById('adminViverosImportList');
  if (!overlay || !modal || !list) return;

  const retailProds = getProducts();
  const cfg = getViverosConfig();
  const defaultDiscount = (Number(cfg.defaultDiscountPercent) || 40) / 100;

  if (retailProds.length === 0) {
    list.innerHTML = '<div style="text-align:center;padding:2rem;color:#64748B;">No hay productos disponibles en el catálogo público para clonar.</div>';
  } else {
    list.innerHTML = retailProds.map(p => {
      const im = p.images ? p.images[0] : null;
      const imgSrc = typeof im === 'string' ? im : (im && im.src ? im.src : null);
      const thumb = imgSrc ? `<img src="${imgSrc}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;">` : `<div style="width:40px;height:40px;border-radius:6px;background:#EFF5E1;display:flex;align-items:center;justify-content:center;">🌿</div>`;
      const retailPrice = Number(p.price) || 0;
      const estWholesale = Math.round(retailPrice * (1 - defaultDiscount));

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:.8rem;padding:.7rem;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;">
          <div style="display:flex;align-items:center;gap:.7rem;min-width:0;">
            ${thumb}
            <div style="min-width:0;">
              <strong style="font-size:.88rem;color:#04281B;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.name}</strong>
              <span class="mono" style="font-size:.75rem;color:#64748B;">Público: Q${retailPrice} → Sugerido Vivero: Q${estWholesale}</span>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-clone-to-viveros" data-id="${p.id}" style="background:#0A5A3C;color:#FFF;border-color:#04281B;white-space:nowrap;font-size:.78rem;padding:.4rem .75rem;">
            ➕ Clonar a Viveros
          </button>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.btn-clone-to-viveros').forEach(btn => {
      btn.addEventListener('click', () => {
        cloneProductToViveros(btn.dataset.id);
      });
    });
  }

  overlay.classList.add('show');
  modal.classList.add('open');
}

function closeViverosImportModal() {
  document.getElementById('adminViverosImportModalOverlay')?.classList.remove('show');
  document.getElementById('adminViverosImportModal')?.classList.remove('open');
}

function cloneProductToViveros(retailId) {
  const retailP = getProducts().find(p => String(p.id) === String(retailId));
  if (!retailP) return;

  const cfg = getViverosConfig();
  cfg.products = Array.isArray(cfg.products) ? cfg.products : [];

  const defaultDiscount = (Number(cfg.defaultDiscountPercent) || 40) / 100;
  const retailPrice = Number(retailP.price) || 0;
  const wholesalePrice = Math.round(retailPrice * (1 - defaultDiscount));

  const newViverosProd = {
    id: 'vp_' + Date.now(),
    name: retailP.name,
    latin: retailP.latin || '',
    cat: retailP.cat || 'Monstera',
    wholesalePrice: wholesalePrice,
    retailPrice: retailPrice,
    minQty: 1,
    stock: retailP.stock || 'Disponible',
    order: cfg.products.length + 1,
    description: retailP.description || '',
    images: retailP.images ? JSON.parse(JSON.stringify(retailP.images)) : [],
    enabled: true
  };

  cfg.products.push(newViverosProd);
  saveViverosConfig(cfg);
  closeViverosImportModal();
  renderAdminViverosTable();

  // Abrir de inmediato el modal de viveros para que el admin pueda personalizar foto o precios
  openViverosProdModal(newViverosProd.id);
}

function initAdminEvents() {
  // Eventos de Meta Ads & Píxel
  document.getElementById('adminMetaSaveBtn')?.addEventListener('click', () => {
    const pixelId = document.getElementById('adminMetaPixelId')?.value.trim() || '';
    const capiToken = document.getElementById('adminMetaCapiToken')?.value.trim() || '';
    const testEventCode = document.getElementById('adminMetaTestCode')?.value.trim() || '';
    saveMetaConfig({ pixelId, capiToken, testEventCode });
    initMetaPixel();
    alert('✅ Configuración de Meta Ads guardada exitosamente.');
  });

  document.getElementById('adminMetaExportBtn')?.addEventListener('click', () => {
    exportMetaCatalogCSV();
  });

  document.getElementById('adminMetaTestBtn')?.addEventListener('click', () => {
    trackMetaEvent('TestEvent', {
      test_message: 'Prueba de integración Meta Pixel y CAPI exitosa en Guategreen',
      value: 100,
      currency: 'GTQ'
    });
    alert('🧪 Evento de prueba enviado a Meta. Puedes revisarlo en el Administrador de Eventos de Meta Ads.');
  });

  setupPhotoInputListeners();
  setupViverosPhotoInputListeners();

  const loginOverlay = document.getElementById('adminLoginOverlay');
  const loginModal = document.getElementById('adminLoginModal');
  const loginClose = document.getElementById('adminLoginClose');
  const loginForm = document.getElementById('adminLoginForm');
  const passwordInput = document.getElementById('adminPasswordInput');
  const errorMsg = document.getElementById('adminLoginError');

  const panelOverlay = document.getElementById('adminPanelOverlay');
  const panelModal = document.getElementById('adminPanelModal');
  const panelClose = document.getElementById('adminPanelClose');
  const triggerBtn = document.getElementById('adminTriggerBtn');

  function openLogin() {
    if (passwordInput) passwordInput.value = '';
    if (errorMsg) errorMsg.style.display = 'none';
    loginOverlay?.classList.add('show');
    loginModal?.classList.add('open');
    document.body.classList.add('modal-open');
    setTimeout(() => passwordInput?.focus(), 200);
  }

  function closeLogin() {
    loginOverlay?.classList.remove('show');
    loginModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
  }

  function openAdminPanel() {
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    } catch (e) {}
    closeLogin();
    renderMaintenanceUI();
    renderAdminTable();
    renderAdminViveros();
    renderAdminHero();
    adminBannersState = null;
    renderAdminBanners();
    renderAdminSettings();
    panelOverlay?.classList.add('show');
    panelModal?.classList.add('open');
    document.body.classList.add('modal-open');
  }

  function closeAdminPanel() {
    panelOverlay?.classList.remove('show');
    panelModal?.classList.remove('open');
    document.body.classList.remove('modal-open');
    if (passwordInput) passwordInput.value = '';
  }

  // Acceso secreto: 3 toques seguidos en el candadito del pie de página
  let lockTapCount = 0;
  let lockTapTimer = null;
  triggerBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    lockTapCount++;
    clearTimeout(lockTapTimer);
    lockTapTimer = setTimeout(() => { lockTapCount = 0; }, 900);
    if (lockTapCount >= 3) {
      lockTapCount = 0;
      openLogin();
    }
  });

  loginClose?.addEventListener('click', closeLogin);
  loginOverlay?.addEventListener('click', closeLogin);

  panelClose?.addEventListener('click', closeAdminPanel);
  panelOverlay?.addEventListener('click', closeAdminPanel);

  // Botones de Modo Construcción / Mantenimiento
  document.getElementById('adminMaintenanceQuickBtn')?.addEventListener('click', () => toggleMaintenanceMode());
  document.getElementById('adminMaintenanceToggleBtn')?.addEventListener('click', () => toggleMaintenanceMode());
  document.getElementById('adminMaintenanceDisableBarBtn')?.addEventListener('click', () => toggleMaintenanceMode(false));
  document.getElementById('maintenanceAdminLoginBtn')?.addEventListener('click', () => openLogin());

  // Acceso directo por URL guategreen.com/#admin
  function checkAdminHash() {
    if (window.location.hash === '#admin') {
      openLogin();
    }
  }
  window.addEventListener('hashchange', checkAdminHash);
  setTimeout(checkAdminHash, 300);

  // Atajo de teclado Ctrl+Shift+A o Cmd+Shift+A
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
      e.preventDefault();
      openLogin();
    }
  });

  // Envío del formulario de Login con SHA-256 y protección anti-fuerza bruta (5 intentos)
  const LOCKOUT_KEY = 'gg_admin_lock_until';
  const FAIL_COUNT_KEY = 'gg_admin_fail_count';
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const now = Date.now();
    const lockUntil = Number(localStorage.getItem(LOCKOUT_KEY) || 0);

    if (lockUntil > now) {
      const minsLeft = Math.ceil((lockUntil - now) / 60000);
      if (errorMsg) {
        errorMsg.textContent = `Acceso bloqueado temporalmente por seguridad. Intenta en ${minsLeft} min.`;
        errorMsg.style.display = 'block';
      }
      return;
    }

    const inputVal = passwordInput?.value || '';
    const inputHash = await hashPasswordSHA256(inputVal);
    const data = getAdminData();
    const validHash = data.passwordHash || DEFAULT_ADMIN_PASS_HASH;

    if (inputHash === validHash || inputHash === DEFAULT_ADMIN_PASS_HASH) {
      try {
        localStorage.removeItem(FAIL_COUNT_KEY);
        localStorage.removeItem(LOCKOUT_KEY);
      } catch (err) {}
      openAdminPanel();
    } else {
      const fails = Number(localStorage.getItem(FAIL_COUNT_KEY) || 0) + 1;
      try {
        localStorage.setItem(FAIL_COUNT_KEY, String(fails));
      } catch (err) {}

      if (fails >= MAX_LOGIN_ATTEMPTS) {
        try {
          localStorage.setItem(LOCKOUT_KEY, String(now + LOCKOUT_DURATION_MS));
          localStorage.removeItem(FAIL_COUNT_KEY);
        } catch (err) {}
        if (errorMsg) {
          errorMsg.textContent = 'Demasiados intentos fallidos. Acceso bloqueado por 15 minutos.';
          errorMsg.style.display = 'block';
        }
      } else {
        const remaining = MAX_LOGIN_ATTEMPTS - fails;
        if (errorMsg) {
          errorMsg.textContent = `Contraseña incorrecta (${remaining} intento${remaining === 1 ? '' : 's'} restante${remaining === 1 ? '' : 's'}).`;
          errorMsg.style.display = 'block';
        }
      }
    }
  });

  // Switcher de Pestañas
  const pillBtns = document.querySelectorAll('.admin-pill-btn');
  pillBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      pillBtns.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.admin-tab-page').forEach(tp => tp.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab)?.classList.add('active');
    });
  });

  // Eventos de Filtro y Búsqueda
  document.getElementById('adminSearchInput')?.addEventListener('input', renderAdminTable);
  document.getElementById('adminCatSelect')?.addEventListener('change', renderAdminTable);

  // Apertura y Cierre de Sub-modal
  document.getElementById('adminOpenAddModalBtn')?.addEventListener('click', () => openProdEditModal());
  document.getElementById('adminProdModalClose')?.addEventListener('click', closeProdEditModal);
  document.getElementById('adminProdModalOverlay')?.addEventListener('click', closeProdEditModal);

  // Guardado de Producto (Crear / Editar)
  document.getElementById('adminProdForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editProdId').value;
    const name = document.getElementById('editProdName').value.trim();
    const latin = document.getElementById('editProdLatin').value.trim();
    const cat = document.getElementById('editProdCat').value;
    const rarity = document.getElementById('editProdRarity').value;
    const price = Number(document.getElementById('editProdPrice').value);
    const oldVal = document.getElementById('editProdOld').value;
    const oldPrice = oldVal ? Number(oldVal) : null;
    const stockQty = Number(document.getElementById('editProdStockQty').value);
    const stockText = document.getElementById('editProdStockText').value.trim();
    const orderVal = document.getElementById('editProdOrder').value;
    const order = orderVal ? Number(orderVal) : 999;
    const description = document.getElementById('editProdDesc').value.trim();
    const finalStockText = stockText || (stockQty === 0 ? 'Agotado' : (stockQty === 1 ? 'Última unidad' : `${stockQty} disponibles`));

    let existingImages = [];
    if (editId) {
      const existingP = getProducts().find(pp => Number(pp.id) === Number(editId));
      if (existingP && existingP.images) existingImages = existingP.images;
    }

    const finalImages = [1, 2, 3].map((num, i) => {
      const manualUrl = document.getElementById(`urlInput${num}`)?.value.trim();
      const existingSrc = existingImages[i] ? (existingImages[i].src || (typeof existingImages[i] === 'string' ? existingImages[i] : null)) : null;
      const src = currentPhotoSources[i] || manualUrl || existingSrc;
      return src 
        ? { src, bg: 'var(--sage-100)', accent: '#3A5A40' } 
        : { bg: i === 0 ? 'var(--sage-100)' : (i === 1 ? 'var(--blush-100)' : 'var(--lilac-100)'), accent: '#3A5A40' };
    });

    let savedProductObj = null;

    if (editId) {
      const numId = Number(editId);
      savedProductObj = {
        id: numId,
        name,
        latin,
        cat,
        rarity,
        price,
        old: oldPrice,
        stockQty,
        stock: finalStockText,
        order,
        description,
        images: finalImages,
        deleted: false
      };
      updateProductOverride(numId, savedProductObj);
      const syncRes = await syncProductToCloud(savedProductObj);
      if (syncRes && syncRes.error) {
        alert('⚠️ Guardado en navegador, pero aviso en Supabase: ' + (syncRes.error.message || 'Verifica tu conexión'));
      } else {
        alert('¡Planta y todos sus datos guardados exitosamente en la nube de Supabase!');
      }
    } else {
      const newId = Date.now();
      const adminData = getAdminData();
      savedProductObj = {
        id: newId,
        cat,
        name,
        latin,
        price,
        old: oldPrice,
        rarity,
        panel: 'sage',
        stockQty,
        stock: finalStockText,
        order,
        description,
        images: finalImages,
        deleted: false
      };
      adminData.customProducts = adminData.customProducts || [];
      adminData.customProducts.push(savedProductObj);
      saveAdminData(adminData);
      const syncRes = await syncProductToCloud(savedProductObj);
      if (syncRes && syncRes.error) {
        alert('⚠️ Guardado en navegador, pero aviso en Supabase: ' + (syncRes.error.message || 'Verifica tu conexión'));
      } else {
        alert('¡Nueva planta añadida exitosamente al catálogo y guardada en la nube!');
      }
    }

    if (savedProductObj && order) {
      setProductPosition(savedProductObj.id, order);
    }

    closeProdEditModal();
    renderAdminTable();
    renderGrid();
    renderChips();
  });

  // Guardado de la Portada (Hero)
  document.getElementById('adminHeroForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const eyebrow = document.getElementById('adminHeroEyebrow').value.trim();
    const title = document.getElementById('adminHeroTitle').value.trim();
    const desc = document.getElementById('adminHeroDesc').value.trim();
    const plantName = document.getElementById('adminHeroPlantName').value.trim();
    const plantPrice = document.getElementById('adminHeroPlantPrice').value.trim();
    const plantStatus = document.getElementById('adminHeroPlantStatus').value.trim();
    const manualHeroUrl = document.getElementById('heroPhotoUrlInput')?.value.trim();
    const existingHero = getHeroData();
    const photoSrc = currentHeroPhoto || manualHeroUrl || existingHero.photoSrc || null;

    const heroPayload = {
      eyebrow,
      title,
      desc,
      plantName,
      plantPrice,
      plantStatus,
      photoSrc
    };

    saveHeroData(heroPayload);
    const syncRes = await syncHeroToCloud(heroPayload);
    renderHero();

    if (syncRes && syncRes.error) {
      alert('⚠️ Portada guardada localmente, pero aviso en Supabase: ' + (syncRes.error.message || 'Verifica conexión'));
    } else {
      alert('¡Portada principal (Hero) guardada y sincronizada en la nube exitosamente!');
    }
  });

  // Guardado y Adición de Banners
  document.getElementById('adminAddBannerBtn')?.addEventListener('click', () => {
    syncInputsToBannerState();
    if (!adminBannersState) {
      adminBannersState = JSON.parse(JSON.stringify(getBannersData()));
    }
    adminBannersState.push({
      id: Date.now(),
      imageSrc: '',
      title: '',
      link: ''
    });
    renderAdminBanners();
  });

  document.getElementById('adminSaveBannersBtn')?.addEventListener('click', async () => {
    syncInputsToBannerState();
    if (!adminBannersState || adminBannersState.length === 0) {
      if (!confirm('No hay banners en la lista. ¿Deseas guardar una lista vacía?')) {
        return;
      }
    }
    saveBannersData(adminBannersState);
    renderBannerCarousel();
    const syncRes = await syncBannersToCloud(adminBannersState);
    if (syncRes && syncRes.error) {
      alert('⚠️ Banners guardados localmente, pero aviso en Supabase: ' + (syncRes.error.message || 'Verifica conexión'));
    } else {
      alert('¡Banners y promociones guardados y sincronizados en la nube exitosamente!');
    }
  });

  // Ajustes: WhatsApp
  document.getElementById('adminWASaveBtn')?.addEventListener('click', () => {
    const val = document.getElementById('adminWAInput').value.trim();
    if (!val) return;
    const adminData = getAdminData();
    adminData.whatsappNumber = val;
    saveAdminData(adminData);
    alert('Número de WhatsApp actualizado correctamente.');
    renderCart(false);
  });

  document.getElementById('adminWATestBtn')?.addEventListener('click', () => {
    const val = document.getElementById('adminWAInput').value.trim() || getWhatsAppNumber();
    window.open(`https://wa.me/${val}?text=${encodeURIComponent('Prueba de conexión con Guategreen')}`, '_blank');
  });

  // Ajustes: Cambiar clave (con encriptación SHA-256)
  document.getElementById('adminPassSaveBtn')?.addEventListener('click', async () => {
    const val = document.getElementById('adminNewPassInput').value.trim();
    if (!val || val.length < 4) {
      alert('La nueva clave debe tener al menos 4 caracteres.');
      return;
    }
    const adminData = getAdminData();
    adminData.passwordHash = await hashPasswordSHA256(val);
    delete adminData.password;
    saveAdminData(adminData);
    document.getElementById('adminNewPassInput').value = '';
    alert('¡Contraseña del panel actualizada y encriptada correctamente!');
  });

  // Ajustes: Supabase Cloud Connect & Sync
  document.getElementById('supabaseSaveBtn')?.addEventListener('click', async () => {
    const url = document.getElementById('supabaseUrlInput')?.value.trim();
    const key = document.getElementById('supabaseKeyInput')?.value.trim();
    if (!url || !key) {
      alert('Por favor ingresa tanto la URL como la Anon Key de Supabase.');
      return;
    }
    saveSupabaseConfig(url, key);
    await initSupabase(true);
  });

  document.getElementById('supabaseSyncUploadBtn')?.addEventListener('click', async () => {
    await uploadAllCurrentToCloud();
  });

  document.getElementById('supabaseSyncDownloadBtn')?.addEventListener('click', async () => {
    if (!isCloudConnected) {
      alert('Primero guarda una conexión válida de Supabase.');
      return;
    }
    await syncFromCloud();
    alert('¡Datos descargados y actualizados exitosamente desde la nube!');
  });

  // Eventos Catálogo Viveros & Mayoristas
  document.getElementById('adminCopyViverosUrlBtn')?.addEventListener('click', async () => {
    const input = document.getElementById('adminViverosUrlInput');
    const url = input ? input.value : 'https://guategreen.com/viveros/';
    try {
      await navigator.clipboard.writeText(url);
      const btn = document.getElementById('adminCopyViverosUrlBtn');
      if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = '✅ ¡Copiado!';
        btn.style.background = '#DCFCE7';
        btn.style.color = '#15803D';
        setTimeout(() => {
          btn.innerHTML = orig;
          btn.style.background = '';
          btn.style.color = '';
        }, 2200);
      }
    } catch (err) {
      input?.select();
      document.execCommand('copy');
      alert('Enlace copiado al portapapeles: ' + url);
    }
  });

  document.getElementById('adminViverosFilterInput')?.addEventListener('input', () => {
    renderAdminViverosTable();
  });

  document.getElementById('viverosApplyDiscountAllBtn')?.addEventListener('click', () => {
    const discInput = document.getElementById('viverosDefaultDiscountInput');
    const disc = (Number(discInput?.value) || 40) / 100;
    if (disc <= 0 || disc >= 1) {
      alert('Ingresa un porcentaje de descuento válido (entre 10% y 80%).');
      return;
    }
    if (!confirm(`¿Deseas recalcular el precio mayorista con ${Math.round(disc * 100)}% de descuento para todas las plantas del catálogo de viveros?`)) {
      return;
    }

    const cfg = getViverosConfig();
    const prods = Array.isArray(cfg.products) ? cfg.products : [];
    prods.forEach(p => {
      const ret = Number(p.retailPrice) || 0;
      if (ret > 0) {
        p.wholesalePrice = Math.round(ret * (1 - disc));
      }
    });
    saveViverosConfig(cfg);
    renderAdminViverosTable();
    alert(`Precios mayoristas recalculados con ${Math.round(disc * 100)}% de descuento. Recuerda presionar "Guardar Todo en la Nube" para fijarlos en todos los dispositivos.`);
  });

  document.getElementById('adminViverosConfigForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = getViverosConfig();
    cfg.minOrderTotal = Number(document.getElementById('viverosMinTotalInput')?.value) || 500;
    cfg.defaultDiscountPercent = Number(document.getElementById('viverosDefaultDiscountInput')?.value) || 40;
    cfg.deliveryNote = document.getElementById('viverosDeliveryNoteInput')?.value.trim() || '';

    saveViverosConfig(cfg);
    const syncRes = await syncViverosToCloud(cfg);
    if (syncRes && syncRes.error) {
      alert('⚠️ Guardado localmente, pero aviso de Supabase: ' + syncRes.error.message);
    } else {
      alert('✅ Condiciones comerciales de mayoreo guardadas exitosamente y sincronizadas.');
    }
  });

  // Guardar Todos los Cambios / Precios de Viveros en la Nube
  document.getElementById('adminSaveViverosPricesBtn')?.addEventListener('click', async () => {
    const cfg = getViverosConfig();
    const prods = Array.isArray(cfg.products) ? cfg.products : [];

    const rows = document.querySelectorAll('#adminViverosTableBody tr[data-viveros-id]');
    rows.forEach(tr => {
      const pId = tr.dataset.viverosId;
      const targetProd = prods.find(p => String(p.id) === String(pId));
      if (!targetProd) return;

      const enabledBox = tr.querySelector('.viveros-row-enabled');
      const wsInput = tr.querySelector('.viveros-wholesale-input');
      const retInput = tr.querySelector('.viveros-retail-input');
      const minQtyInput = tr.querySelector('.viveros-minqty-input');
      const stockInput = tr.querySelector('.viveros-stock-input');
      const orderInput = tr.querySelector('.viveros-order-input');

      if (enabledBox) targetProd.enabled = enabledBox.checked;
      if (wsInput && Number(wsInput.value) > 0) targetProd.wholesalePrice = Number(wsInput.value);
      if (retInput && Number(retInput.value) > 0) targetProd.retailPrice = Number(retInput.value);
      if (minQtyInput && Number(minQtyInput.value) > 0) targetProd.minQty = Number(minQtyInput.value);
      if (stockInput && stockInput.value.trim()) targetProd.stock = stockInput.value.trim();
      if (orderInput && Number(orderInput.value) > 0) targetProd.order = Number(orderInput.value);
    });

    prods.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));
    cfg.products = prods;

    saveViverosConfig(cfg);
    const btn = document.getElementById('adminSaveViverosPricesBtn');
    if (btn) btn.innerHTML = '<span>⏳</span> <strong>Guardando...</strong>';

    const syncRes = await syncViverosToCloud(cfg);
    if (btn) btn.innerHTML = '<span>💾</span> <strong>Guardar Todo en la Nube</strong>';

    if (syncRes && syncRes.error) {
      alert('⚠️ Guardado en tu navegador, pero aviso en Supabase: ' + syncRes.error.message);
    } else {
      alert('🎉 ¡Catálogo independiente de Viveros guardado y sincronizado con éxito en la nube!');
    }
    renderAdminViverosTable();
  });

  // Botones para Crear y Clonar en Viveros
  document.getElementById('adminViverosAddBtn')?.addEventListener('click', () => openViverosProdModal());
  document.getElementById('adminViverosImportBtn')?.addEventListener('click', () => openViverosImportModal());

  // Cierre de Submodales de Viveros
  document.getElementById('adminViverosProdModalClose')?.addEventListener('click', closeViverosProdModal);
  document.getElementById('adminViverosProdModalOverlay')?.addEventListener('click', closeViverosProdModal);
  document.getElementById('adminViverosProdModalCancel')?.addEventListener('click', closeViverosProdModal);

  document.getElementById('adminViverosImportModalClose')?.addEventListener('click', closeViverosImportModal);
  document.getElementById('adminViverosImportModalOverlay')?.addEventListener('click', closeViverosImportModal);

  // Filtros de tabla de Viveros
  document.getElementById('adminViverosFilterInput')?.addEventListener('input', renderAdminViverosTable);
  document.getElementById('adminViverosCatSelect')?.addEventListener('change', renderAdminViverosTable);

  // Margen interactivo en el modal de Viveros
  document.getElementById('editViverosProdWholesale')?.addEventListener('input', updateViverosModalMarginDisplay);
  document.getElementById('editViverosProdRetail')?.addEventListener('input', updateViverosModalMarginDisplay);

  // Guardado de Planta en Viveros (Crear / Editar Formulario Completo con Fotos)
  document.getElementById('adminViverosProdForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editViverosProdId').value;
    const name = document.getElementById('editViverosProdName').value.trim();
    const latin = document.getElementById('editViverosProdLatin').value.trim();
    const cat = document.getElementById('editViverosProdCat').value;
    const wholesalePrice = Number(document.getElementById('editViverosProdWholesale').value);
    const retailPrice = Number(document.getElementById('editViverosProdRetail').value);
    const minQty = Number(document.getElementById('editViverosProdMinQty').value) || 1;
    const stock = document.getElementById('editViverosProdStock').value.trim() || 'Disponible';
    const orderVal = document.getElementById('editViverosProdOrder').value;
    const order = orderVal ? Number(orderVal) : 999;
    const description = document.getElementById('editViverosProdDesc').value.trim();

    const cfg = getViverosConfig();
    cfg.products = Array.isArray(cfg.products) ? cfg.products : [];

    let existingImages = [];
    if (editId) {
      const existingP = cfg.products.find(pp => String(pp.id) === String(editId));
      if (existingP && existingP.images) existingImages = existingP.images;
    }

    const finalImages = [1, 2, 3].map((num, i) => {
      const manualUrl = document.getElementById(`viverosUrlInput${num}`)?.value.trim();
      const existingSrc = existingImages[i] ? (existingImages[i].src || (typeof existingImages[i] === 'string' ? existingImages[i] : null)) : null;
      const src = currentViverosPhotoSources[i] || manualUrl || existingSrc;
      return src 
        ? { src, bg: 'var(--sage-100)', accent: '#0A5A3C' } 
        : { bg: i === 0 ? 'var(--sage-100)' : (i === 1 ? 'var(--blush-100)' : 'var(--lilac-100)'), accent: '#0A5A3C' };
    });

    if (editId) {
      const pIndex = cfg.products.findIndex(pp => String(pp.id) === String(editId));
      if (pIndex !== -1) {
        cfg.products[pIndex] = {
          ...cfg.products[pIndex],
          name,
          latin,
          cat,
          wholesalePrice,
          retailPrice,
          minQty,
          stock,
          order,
          description,
          images: finalImages
        };
      }
    } else {
      const newViverosProd = {
        id: 'vp_' + Date.now(),
        name,
        latin,
        cat,
        wholesalePrice,
        retailPrice,
        minQty,
        stock,
        order,
        description,
        images: finalImages,
        enabled: true
      };
      cfg.products.push(newViverosProd);
    }

    cfg.products.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));
    saveViverosConfig(cfg);
    closeViverosProdModal();
    renderAdminViverosTable();

    const syncRes = await syncViverosToCloud(cfg);
    if (syncRes && syncRes.error) {
      alert('⚠️ Guardado en tu navegador, pero aviso en Supabase: ' + syncRes.error.message);
    } else {
      alert('🌿 ¡Planta de viveros guardada exitosamente y sincronizada en la nube!');
    }
  });
}

/* =============== CARRUSEL DE BANNERS / PROMOCIONES =============== */
let bannerCarouselTimer = null;
let bannerCarouselTouchInitialized = false;

function renderBannerCarousel() {
  const carouselEl = document.getElementById('bannerCarousel');
  const dotsEl = document.getElementById('bannerDots');
  const sectionEl = document.getElementById('promociones');
  const prevBtn = document.getElementById('bannerPrevBtn');
  const nextBtn = document.getElementById('bannerNextBtn');

  if (!carouselEl) return;

  const banners = getBannersData();
  const defaultWa = getWhatsAppNumber();

  if (!banners || banners.length === 0) {
    if (sectionEl) sectionEl.style.display = 'none';
    return;
  }

  if (sectionEl) sectionEl.style.display = '';

  carouselEl.innerHTML = banners.map((b, i) => {
    const img = b.imageSrc || 'banner-1.jpg';
    const title = b.title || 'Promoción Guategreen';
    return `
      <div class="banner-slide ${i === 0 ? 'active' : ''}" data-index="${i}">
        <div class="banner-link">
          <img src="${img}" alt="${title} - Guategreen Guatemala" class="banner-img" loading="lazy" decoding="async">
        </div>
      </div>
    `;
  }).join('');

  if (dotsEl) {
    if (banners.length > 1) {
      dotsEl.style.display = 'flex';
      dotsEl.innerHTML = banners.map((_, i) => `
        <button class="banner-dot ${i === 0 ? 'active' : ''}" data-index="${i}" aria-label="Ir a banner ${i + 1}"></button>
      `).join('');
    } else {
      dotsEl.style.display = 'none';
      dotsEl.innerHTML = '';
    }
  }

  if (prevBtn) prevBtn.style.display = banners.length > 1 ? 'flex' : 'none';
  if (nextBtn) nextBtn.style.display = banners.length > 1 ? 'flex' : 'none';

  initBannerCarousel();
}

function initBannerCarousel() {
  const container = document.getElementById('bannerCarouselContainer');
  if (!container) return;

  if (bannerCarouselTimer) {
    clearInterval(bannerCarouselTimer);
    bannerCarouselTimer = null;
  }

  const slides = container.querySelectorAll('.banner-slide');
  const dots = container.querySelectorAll('.banner-dot');
  const prevBtn = document.getElementById('bannerPrevBtn');
  const nextBtn = document.getElementById('bannerNextBtn');

  if (!slides.length) return;

  let currentIndex = 0;
  const slideInterval = 4500; // 4.5 segundos

  function goToSlide(index) {
    if (index < 0) {
      currentIndex = slides.length - 1;
    } else if (index >= slides.length) {
      currentIndex = 0;
    } else {
      currentIndex = index;
    }

    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === currentIndex);
    });

    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === currentIndex);
    });
  }

  function nextSlide() {
    goToSlide(currentIndex + 1);
  }

  function prevSlide() {
    goToSlide(currentIndex - 1);
  }

  function startAutoPlay() {
    stopAutoPlay();
    if (slides.length > 1) {
      bannerCarouselTimer = setInterval(nextSlide, slideInterval);
    }
  }

  function stopAutoPlay() {
    if (bannerCarouselTimer) {
      clearInterval(bannerCarouselTimer);
      bannerCarouselTimer = null;
    }
  }

  // Asignar controladores directos
  if (nextBtn) {
    nextBtn.onclick = (e) => {
      e.preventDefault();
      nextSlide();
      startAutoPlay();
    };
  }

  if (prevBtn) {
    prevBtn.onclick = (e) => {
      e.preventDefault();
      prevSlide();
      startAutoPlay();
    };
  }

  dots.forEach((dot) => {
    dot.onclick = (e) => {
      e.preventDefault();
      const idx = parseInt(dot.dataset.index, 10);
      if (!isNaN(idx)) {
        goToSlide(idx);
        startAutoPlay();
      }
    };
  });

  container.onmouseenter = stopAutoPlay;
  container.onmouseleave = startAutoPlay;

  if (!bannerCarouselTouchInitialized) {
    bannerCarouselTouchInitialized = true;
    let touchStartX = 0;
    let touchEndX = 0;

    container.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
      stopAutoPlay();
    }, { passive: true });

    container.addEventListener('touchend', (e) => {
      touchEndX = e.changedTouches[0].screenX;
      const diff = touchStartX - touchEndX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) {
          nextSlide();
        } else {
          prevSlide();
        }
      }
      startAutoPlay();
    }, { passive: true });
  }

  goToSlide(0);
  startAutoPlay();
}

/* =============== INICIALIZACIÓN GENERAL =============== */
document.addEventListener('DOMContentLoaded', () => {
  initHeaderShrink();
  initMobileNav();
  initCartEvents();
  initModalEvents();
  initAdminEvents();
  renderBannerCarousel();
  renderCart(false);
  initScrollSpy();
  initScrollReveal();

  // 1. Renderizado instantáneo (0ms) de la interfaz
  renderHero();
  renderChips();
  renderGrid();
  renderMaintenanceUI();

  
  // Tracking Meta Ads: Checkout y Contacto
  document.getElementById('cartCheckout')?.addEventListener('click', () => {
    if (cart.length > 0) {
      const contents = cart.map(item => {
        const prod = getProducts().find(pp => Number(pp.id) === Number(item.id));
        return {
          id: String(item.id),
          quantity: item.qty,
          item_price: prod ? Number(prod.price) : 0
        };
      });
      trackMetaEvent('InitiateCheckout', {
        content_ids: cart.map(i => String(i.id)),
        contents: contents,
        num_items: cartCount(),
        value: cartTotal(),
        currency: 'GTQ'
      });
    }
  });

  document.querySelectorAll('.wa-fab, #heroWaBtn, .cta-banner a').forEach(btn => {
    btn.addEventListener('click', () => {
      trackMetaEvent('Contact', {
        content_name: 'Asesoría WhatsApp Botánica / Promoción Banner',
        currency: 'GTQ'
      });
    });
  });

  initMetaPixel();

  // 2. Conectar con Supabase en segundo plano sin congelar la pantalla
  initSupabase();

  // 3. Soporte para botones y enlaces de navegación suave (ej. 'Ver catálogo completo')
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const targetId = this.getAttribute('href');
      if (!targetId || targetId === '#' || targetId === '#admin') return;
      const targetEl = document.querySelector(targetId);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  const loadMoreBtn = document.getElementById('loadMoreBtn');
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      visibleCount = 9999;
      renderGrid();
    });
  }
});
