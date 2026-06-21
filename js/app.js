// js/app.js - منطق واجهة العميل وتفاعلات المتجر

let currentSelectedServiceKey = '';
let currentSelectedServiceName = '';
let autoRefreshInterval = null;

// خريطة لترجمة معرّفات الخدمات إلى أسماء عربية
const SERVICE_NAMES = {
  'web_no_domain': 'إنشاء مواقع (بدون دومين)',
  'web_with_domain': 'إنشاء مواقع مع الدومين',
  'branding': 'إنشاء هوية بصرية وشعارات',
  'ai_website': 'إنشاء مواقع داعمة للذكاء الاصطناعي',
  'ai_chatbot': 'إنشاء بوتات ذكاء اصطناعي'
};

// تبديل التبويبات في الصفحة الرئيسية
function switchMainTab(tab) {
  const homeSection = document.getElementById('section-home');
  const storeSection = document.getElementById('section-store');
  const trackSection = document.getElementById('section-track');
  const homeBtn = document.getElementById('btn-tab-home');
  const storeBtn = document.getElementById('btn-tab-store');
  const trackBtn = document.getElementById('btn-tab-track');

  if (tab === 'home') {
    homeSection.style.display = 'flex';
    storeSection.style.display = 'none';
    trackSection.style.display = 'none';
    
    if (homeBtn) homeBtn.classList.add('active');
    if (storeBtn) storeBtn.classList.remove('active');
    if (trackBtn) trackBtn.classList.remove('active');

    // إيقاف التحديث التلقائي لتوفير الموارد
    stopAutoRefresh();
  } else if (tab === 'store') {
    homeSection.style.display = 'none';
    storeSection.style.display = 'block';
    trackSection.style.display = 'none';
    
    if (homeBtn) homeBtn.classList.remove('active');
    if (storeBtn) storeBtn.classList.add('active');
    if (trackBtn) trackBtn.classList.remove('active');
    
    // إيقاف التحديث التلقائي لتوفير الموارد
    stopAutoRefresh();
  } else if (tab === 'track') {
    homeSection.style.display = 'none';
    storeSection.style.display = 'none';
    trackSection.style.display = 'block';
    
    if (homeBtn) homeBtn.classList.remove('active');
    if (storeBtn) storeBtn.classList.remove('active');
    if (trackBtn) trackBtn.classList.add('active');
    
    // التحقق مما إذا كان هناك طلب تم تقديمه مؤخراً لملء الحقل تلقائياً
    const latestOrderId = localStorage.getItem('virex_latest_order_id') || localStorage.getItem('virexo_latest_order_id') || localStorage.getItem('afaq_latest_order_id');
    if (latestOrderId) {
      document.getElementById('track-order-id-input').value = latestOrderId;
      checkOrderStatus();
    }
    
    // بدء التحديث التلقائي لمحاكاة المزامنة اللحظية
    startAutoRefresh();
  }

  // إعادة تشغيل انميشن الدخول للصفحة
  const activeSection = document.querySelector('section:not([style*="display: none"])');
  if (activeSection) {
    activeSection.classList.remove('fade-in-section');
    void activeSection.offsetWidth; // إجبار المتصفح على إعادة الحساب
    activeSection.classList.add('fade-in-section');
  }

  // تحديث خط الانزلاق
  setTimeout(updateNavIndicator, 10);
}

// دالة لتحديث موقع وعرض خط التمرير أسفل القائمة
function updateNavIndicator() {
  const activeBtn = document.querySelector('.nav-links .nav-btn.active');
  const indicator = document.getElementById('nav-indicator');
  if (activeBtn && indicator) {
    const btnWidth = activeBtn.offsetWidth;
    const indicatorWidth = btnWidth * 0.7;
    // in RTL, offsetLeft still represents the distance from the left edge of the offsetParent
    const offsetLeft = activeBtn.offsetLeft + (btnWidth * 0.15);
    
    indicator.style.width = `${indicatorWidth}px`;
    indicator.style.left = `${offsetLeft}px`;
  }
}

// تحديث الخط عند تغيير حجم الشاشة
window.addEventListener('resize', updateNavIndicator);
// تحديث الخط عند تحميل الصفحة
window.addEventListener('DOMContentLoaded', updateNavIndicator);
// للتأكد من الخط بعد اكتمال الخطوط والصور
window.addEventListener('load', updateNavIndicator);

// فتح نافذة الطلب وبدء الخطوات الزمنية
function openOrderModal(serviceKey, serviceName) {
  currentSelectedServiceKey = serviceKey;
  currentSelectedServiceName = serviceName;

  const modal = document.getElementById('order-modal');
  const step1 = document.getElementById('order-step-1');
  const step2 = document.getElementById('order-step-2');
  const step3 = document.getElementById('order-step-3');
  const step4 = document.getElementById('order-step-4');

  // تعيين العنوان
  document.getElementById('welcome-service-title').innerText = `مرحباً بك في خدمة ${serviceName}`;

  // إعادة ضبط الخطوات والمدخلات
  step1.style.display = 'block';
  step2.style.display = 'none';
  step3.style.display = 'none';
  step4.style.display = 'none';
  document.getElementById('step-2-error').style.display = 'none';
  
  // فتح النافذة
  modal.classList.add('active');

  // الخطوة 1: رسالة ترحيبية متلاشية تظهر لمدة 800 مللي ثانية
  setTimeout(() => {
    // تلاشي الخطوة 1 وظهور الخطوة 2 بسلاسة
    step1.style.opacity = '0';
    step1.style.transition = 'opacity 0.5s ease';
    
    setTimeout(() => {
      step1.style.display = 'none';
      step1.style.opacity = '1'; // إعادة ضبط للمرة القادمة
      step2.style.display = 'block';
    }, 500);
  }, 800);
}

// إغلاق نافذة الطلب
function closeOrderModal() {
  const modal = document.getElementById('order-modal');
  modal.classList.remove('active');
  
  // مسح الحقول
  document.getElementById('customer-name').value = '';
  document.getElementById('customer-phone').value = '';
  document.getElementById('customer-email').value = '';
  document.getElementById('service-description').value = '';
}

// الانتقال إلى الخطوة 3 (الوصف) مع التحقق من البيانات
function proceedToStep3() {
  const name = document.getElementById('customer-name').value.trim();
  const phone = document.getElementById('customer-phone').value.trim();
  const email = document.getElementById('customer-email').value.trim();
  const errorDiv = document.getElementById('step-2-error');

  // التحقق: الاسم إلزامي
  if (!name) {
    showToast('يرجى إدخال الاسم الكريم للمتابعة', 'error');
    return;
  }

  // التحقق: البريد الإلكتروني إلزامي
  if (!email) {
    showToast('يرجى إدخال البريد الإلكتروني للمتابعة', 'error');
    return;
  }

  // تحقق بسيط من صيغة البريد الإلكتروني
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    showToast('يرجى إدخال بريد إلكتروني صحيح', 'error');
    return;
  }

  // التحقق: الهاتف إلزامي
  if (!phone) {
    showToast('يرجى إدخال رقم الهاتف للمتابعة', 'error');
    return;
  }

  // التحقق من طول رقم الهاتف (أرقام فقط يجب أن تكون 9 على الأقل)
  const digitsOnly = phone.replace(/\D/g, '');
  if (digitsOnly.length < 9) {
    showToast('يجب أن يتكون رقم الهاتف من 9 إلى 10 أرقام على الأقل', 'error');
    return;
  }

  if (errorDiv) {
    errorDiv.style.display = 'none';
  }
  
  // الانتقال للخطوة 3
  document.getElementById('order-step-2').style.display = 'none';
  document.getElementById('order-step-3').style.display = 'block';
}

// إرسال الطلب وحفظه في Supabase مع تفعيل التوزيع التلقائي
async function submitOrder() {
  const name = document.getElementById('customer-name').value.trim();
  const phone = document.getElementById('customer-phone').value.trim();
  const email = document.getElementById('customer-email').value.trim();
  const description = document.getElementById('service-description').value.trim();

  if (!description) {
    showToast('يرجى كتابة وصف الخدمة التي تريدها بالتفصيل', 'error');
    return;
  }

  // إعداد بيانات الطلب لإرسالها للمستودع المحلي
  const orderData = {
    customerName: name,
    phone: phone,
    email: email,
    serviceType: currentSelectedServiceKey,
    description: description
  };

  // إنشاء الطلب وحفظه عبر storage.js
  const newOrder = await createNewOrder(orderData);

  if (newOrder && newOrder.id) {
    // حفظ معرّف الطلب الأخير في متصفح العميل لتسهيل التتبع
    localStorage.setItem('virex_latest_order_id', newOrder.id);

    // تحديث واجهة الخطوة 4 بالمعلومات الجديدة
    document.getElementById('success-order-id').innerText = newOrder.id;

    // الانتقال للخطوة 4 (شاشة النجاح)
    document.getElementById('order-step-3').style.display = 'none';
    document.getElementById('order-step-4').style.display = 'block';
    
    showToast('تم استلام طلبك بنجاح!', 'success');
  } else {
    showToast('حدث خطأ أثناء حفظ الطلب، يرجى المحاولة لاحقاً', 'error');
  }
}

// الانتقال للتتبع من شاشة النجاح مباشرة
function goToTrackingFromSuccess() {
  const orderId = document.getElementById('success-order-id').innerText;
  closeOrderModal();
  switchMainTab('track');
  document.getElementById('track-order-id-input').value = orderId;
  checkOrderStatus();
}

// الاستعلام عن حالة الطلب وعرض المخرجات
async function checkOrderStatus() {
  const orderIdInput = document.getElementById('track-order-id-input').value.trim().toUpperCase();
  const card = document.getElementById('order-status-card');
  const errorMsg = document.getElementById('track-error-message');

  if (!orderIdInput) {
    showToast('يرجى إدخال رقم الطلب للبحث', 'error');
    return;
  }

  const order = await getOrderById(orderIdInput);

  if (order) {
    card.classList.add('active');
    errorMsg.style.display = 'none';

    // تعبئة البيانات الأساسية
    document.getElementById('status-card-id').innerText = `#${order.id}`;
    document.getElementById('status-card-name').innerText = order.customerName;
    document.getElementById('status-card-service').innerText = SERVICE_NAMES[order.serviceType] || order.serviceType;
    document.getElementById('status-card-desc').innerText = order.description;
    
    // تنسيق التاريخ
    const date = new Date(order.createdAt);
    document.getElementById('status-card-date').innerText = date.toLocaleString('ar-SA');

    // تعيين شارة الحالة
    const badge = document.getElementById('status-card-badge');
    badge.className = 'status-badge'; // إزالة الأصناف القديمة
    
    const deliveryContainer = document.getElementById('delivery-result-container');

    if (order.status === 'pending') {
      badge.innerText = 'قيد الانتظار في قائمة التوزيع';
      badge.classList.add('status-pending');
      deliveryContainer.style.display = 'none';
    } else if (order.status === 'in_progress') {
      badge.innerText = 'قيد التنفيذ والمراجعة الفنية';
      badge.classList.add('status-in-progress');
      deliveryContainer.style.display = 'none';
    } else if (order.status === 'completed') {
      badge.innerText = 'تم تسليم العمل والموافقة عليه';
      badge.classList.add('status-ready');

      deliveryContainer.style.display = 'block';
      document.getElementById('delivery-card-note').innerText = order.delivery.note || 'لا توجد ملاحظات إضافية.';

      const filesList = document.getElementById('delivery-card-files');
      filesList.innerHTML = '';
      if (order.delivery.files && order.delivery.files.length > 0) {
        order.delivery.files.forEach(file => {
          const item = document.createElement('div');
          item.className = 'attachment-item';
          item.innerHTML = `
            <span>${file.name}</span>
            <a href="${file.data}" download="${file.name}" class="attachment-link">
              <i class="fa-solid fa-download"></i> تحميل
            </a>
          `;
          filesList.appendChild(item);
        });
      } else {
        filesList.innerHTML = '<div style="color:var(--text-muted); font-size:0.85rem;">لا توجد ملفات مرفقة لهذا العمل.</div>';
      }
    }
  } else {
    card.classList.remove('active');
    errorMsg.style.display = 'block';
  }
}

// تشغيل تحديث تلقائي دوري كل 4 ثوانٍ لمحاكاة التزامن اللحظي
function startAutoRefresh() {
  stopAutoRefresh(); // منع التكرار
  autoRefreshInterval = setInterval(() => {
    const orderIdInput = document.getElementById('track-order-id-input').value.trim();
    if (orderIdInput && document.getElementById('order-status-card').classList.contains('active')) {
      console.log('جاري تحديث حالة الطلب تلقائياً من localStorage...');
      checkOrderStatus();
    }
  }, 4000);
}

function stopAutoRefresh() {
  if (autoRefreshInterval) {
    clearInterval(autoRefreshInterval);
    autoRefreshInterval = null;
  }
}

// عرض إشعار منبثق (Toast Notification)
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `alert-toast ${type}`;
  
  let icon = '<i class="fa-solid fa-info-circle"></i>';
  if (type === 'success') icon = '<i class="fa-solid fa-circle-check"></i>';
  if (type === 'error') icon = '<i class="fa-solid fa-triangle-exclamation"></i>';

  toast.innerHTML = `${icon} <span>${message}</span>`;
  container.appendChild(toast);

  // إزالة الإشعار بعد 3 ثوانٍ تلقائياً
  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// مستمع لحدث التمرير لإضافة فئة التمرير (scrolled) للشريط العلوي
window.addEventListener('scroll', () => {
  const header = document.querySelector('header');
  if (header) {
    if (window.scrollY > 20) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  }
});

// تحديث حالة المتجر في الصفحة الرئيسية بناءً على حالة الموظفين
async function updateStoreStatusUI() {
  const storeStatusEl = document.getElementById('store-status-display');
  if (!storeStatusEl) return;
  
  if (typeof getAllEmployees !== 'function') return;
  
  try {
    const employees = await getAllEmployees();
    if (!employees || employees.length === 0) return;
    
    const empA = employees.find(e => e.id === 'emp_a') || employees[0];
    const empB = employees.find(e => e.id === 'emp_b') || employees[1];
    
    const isAAvailable = empA && empA.status === 'available';
    const isBAvailable = empB && empB.status === 'available';
    
    if (isAAvailable || isBAvailable) {
      storeStatusEl.className = 'stat-value text-green';
      storeStatusEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> متصل';
    } else {
      storeStatusEl.className = 'stat-value text-red';
      storeStatusEl.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> مغلق';
    }
  } catch (error) {
    console.error('Error updating store status:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  updateStoreStatusUI();
  // تحديث دوري كل دقيقة في حال تغيرت الحالة أثناء تصفح العميل
  setInterval(updateStoreStatusUI, 60000);
});
