// js/dashboard.js - منطق لوحة تحكم الموظفين وإدارة الطلبات

let currentEmployee = null;
let activeDashboardTab = 'my-orders';
let selectedOrderIdForDelivery = '';
let selectedFilesArray = [];
let dbRefreshInterval = null;
let previousMyTotalOrdersCount = -1;

// تشغيل تنبيه صوتي عند وصول طلب جديد
function playNotificationSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    // إعداد نغمة التنبيه الأولى
    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, audioCtx.currentTime); // نغمة E5
    gain1.gain.setValueAtTime(0, audioCtx.currentTime);
    gain1.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.05);
    gain1.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    osc1.connect(gain1);
    gain1.connect(audioCtx.destination);
    osc1.start(audioCtx.currentTime);
    osc1.stop(audioCtx.currentTime + 0.3);

    // إعداد نغمة التنبيه الثانية (مزدوجة)
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15); // نغمة A5
    gain2.gain.setValueAtTime(0, audioCtx.currentTime + 0.15);
    gain2.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.2);
    gain2.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.6);
    osc2.connect(gain2);
    gain2.connect(audioCtx.destination);
    osc2.start(audioCtx.currentTime + 0.15);
    osc2.stop(audioCtx.currentTime + 0.6);
    
  } catch(e) {
    console.log('Audio error:', e);
  }
}

// أسماء الخدمات المترجمة للموظف
const SERVICE_NAMES = {
  'web_no_domain': 'إنشاء مواقع (بدون دومين)',
  'web_with_domain': 'إنشاء مواقع مع الدومين',
  'branding': 'إنشاء هوية بصرية وشعارات',
  'ai_website': 'إنشاء مواقع داعمة للذكاء الاصطناعي',
  'ai_chatbot': 'إنشاء بوتات ذكاء اصطناعي'
};

// تهيئة اللوحة الفنية عند تحميل الصفحة
window.addEventListener('DOMContentLoaded', () => {
  initializeDashboard();
  initDragAndDrop();
});

// فحص الجلسة وتهيئة الواجهة
async function initializeDashboard() {
  currentEmployee = await getCurrentEmployee();

  const loginSec = document.getElementById('login-section');
  const workspaceSec = document.getElementById('workspace-section');

  if (currentEmployee) {
    // الموظف مسجل دخوله بالفعل
    loginSec.style.display = 'none';
    workspaceSec.style.display = 'grid';

    // ملء بيانات الموظف في الجانب الأيسر
    document.getElementById('emp-profile-name').innerText = currentEmployee.name;
    document.getElementById('emp-profile-username').innerText = `@${currentEmployee.username}`;
    
    // ضبط حالة توفر الموظف
    const isAvailable = currentEmployee.status && currentEmployee.status.startsWith('available');
    const statusCheckbox = document.getElementById('emp-status-checkbox');
    statusCheckbox.checked = isAvailable;
    
    document.getElementById('status-toggle-text').innerText = isAvailable 
      ? 'متاح حالياً لاستقبال الطلبات' 
      : 'مشغول حالياً ولا يستقبل طلبات';

    // تحميل وعرض الطلبات
    await loadAndRenderOrders();

    // تشغيل التحديث التلقائي لبيانات لوحة التحكم كل 5 ثوانٍ
    startDashboardAutoRefresh();
  } else {
    // الموظف ليس مسجل دخوله
    loginSec.style.display = 'block';
    workspaceSec.style.display = 'none';
    stopDashboardAutoRefresh();
  }
}

// معالجة تسجيل الدخول
async function handleLogin() {
  const userEl = document.getElementById('login-username');
  const passEl = document.getElementById('login-password');
  const errEl = document.getElementById('login-error');

  const username = userEl.value.trim();
  const password = passEl.value.trim();

  if (!username || !password) {
    showToast('يرجى إدخال اسم المستخدم وكلمة المرور', 'error');
    return;
  }

  // محاولة تسجيل الدخول عبر المكتبة المشتركة
  const employee = await loginEmployee(username, password);

  if (employee) {
    errEl.style.display = 'none';
    userEl.value = '';
    passEl.value = '';
    
    showToast(`مرحباً بك مجدداً المهندس ${employee.name}`, 'success');
    await initializeDashboard();
  } else {
    errEl.style.display = 'block';
  }
}

// معالجة تسجيل الخروج
function handleLogout() {
  logoutEmployee();
  showToast('تم تسجيل الخروج بنجاح', 'success');
  initializeDashboard();
}

// تبديل حالة توفر الموظف (متاح / مشغول)
async function handleStatusToggle() {
  if (!currentEmployee) return;
  
  const checkbox = document.getElementById('emp-status-checkbox');
  const isAvailable = checkbox.checked;
  
  // تحديث في Supabase
  const updatedEmp = await toggleEmployeeStatus(currentEmployee.id, isAvailable);
  
  if (updatedEmp) {
    currentEmployee = updatedEmp;
    
    document.getElementById('status-toggle-text').innerText = isAvailable 
      ? 'متاح حالياً لاستقبال الطلبات' 
      : 'مشغول حالياً ولا يستقبل طلبات';
      
    showToast(isAvailable ? 'حالتك الآن: متاح لاستقبال الطلبات' : 'حالتك الآن: مشغول', 'info');
  }
}

// تبديل تبويبات اللوحة
function switchDashboardTab(tabName) {
  activeDashboardTab = tabName;
  
  // تحديث أصناف الأزرار النشطة
  document.getElementById('tab-my-orders').classList.toggle('active', tabName === 'my-orders');
  document.getElementById('tab-pending-orders').classList.toggle('active', tabName === 'pending-orders');
  document.getElementById('tab-completed-orders').classList.toggle('active', tabName === 'completed-orders');

  // إظهار المحتوى المناسب
  document.getElementById('content-my-orders').classList.toggle('active', tabName === 'my-orders');
  document.getElementById('content-pending-orders').classList.toggle('active', tabName === 'pending-orders');
  document.getElementById('content-completed-orders').classList.toggle('active', tabName === 'completed-orders');

  // إعادة تشغيل الحركة
  const activeContent = document.getElementById(`content-${tabName}`);
  if (activeContent) {
    activeContent.style.animation = 'none';
    void activeContent.offsetWidth; // إجبار المتصفح على الحساب
    activeContent.style.animation = null;
  }

  loadAndRenderOrders();
}

// تحميل وعرض الطلبات وتحديث الشارات الرقمية
async function loadAndRenderOrders() {
  if (!currentEmployee) return;

  const allFetchedOrders = await getAllOrders();
  // تصفية الطلبات لتكون الخاصة بالموظف الحالي فقط (لا يرى طلبات الآخرين)
  const orders = allFetchedOrders.filter(o => o.assignedTo === currentEmployee.id);
  
  // التحقق من وجود طلب جديد لتشغيل الصوت
  if (previousMyTotalOrdersCount !== -1 && orders.length > previousMyTotalOrdersCount) {
    playNotificationSound();
    showToast('طلب جديد متاح!', 'success');
  }
  previousMyTotalOrdersCount = orders.length;

  const allEmployees = await getAllEmployees();
  
  // تحديث حالة نشاط الموظف الحالي (نبضة اتصال)
  const baseStatus = currentEmployee.status ? currentEmployee.status.split('_')[0] : 'available';
  const newStatus = baseStatus + '_' + new Date().getTime();
  updateEmployeeActivity(currentEmployee.id, newStatus);

  // تحديث قائمة فريق العمل وحالة الاتصال
  const teamList = document.getElementById('team-status-list');
  if (teamList) {
    teamList.innerHTML = '';
    const now = new Date().getTime();
    allEmployees.forEach(emp => {
      // نستخرج وقت آخر نشاط من عمود status
      let lastActiveTime = 0;
      if (emp.status && emp.status.includes('_')) {
        lastActiveTime = parseInt(emp.status.split('_')[1]) || 0;
      }
      const isOnline = (now - lastActiveTime) < 120000;
      
      const statusColor = isOnline ? '#48bb78' : '#718096';
      const statusText = isOnline ? 'متصل' : 'غير متصل';
      const isMe = emp.id === currentEmployee.id ? ' (أنت)' : '';
      
      const li = document.createElement('li');
      li.style.display = 'flex';
      li.style.alignItems = 'center';
      li.style.gap = '0.5rem';
      li.style.color = 'var(--text-main)';
      li.style.fontSize = '0.9rem';
      li.innerHTML = `
        <span style="width: 10px; height: 10px; border-radius: 50%; background-color: ${statusColor}; display: inline-block; box-shadow: 0 0 5px ${statusColor}80;"></span>
        <span style="flex: 1;">${emp.name}${isMe}</span>
        <span style="font-size: 0.75rem; color: ${statusColor};">${statusText}</span>
      `;
      teamList.appendChild(li);
    });
  }

  // 1. حساب أرقام الشارات للتبويبات
  const myOrdersCount = orders.filter(
    o => o.assignedTo === currentEmployee.id && (o.status === 'pending' || o.status === 'in_progress')
  ).length;

  const pendingOrdersCount = orders.filter(o => o.status === 'pending').length;
  
  const completedOrdersCount = orders.filter(o => o.status === 'completed').length;

  // تحديث الشارات في الواجهة
  document.getElementById('badge-my-orders').innerText = myOrdersCount;
  document.getElementById('badge-pending-orders').innerText = pendingOrdersCount;
  document.getElementById('badge-completed-orders').innerText = completedOrdersCount;

  // 2. تصفية وعرض الطلبات للتبويب النشط
  if (activeDashboardTab === 'my-orders') {
    const myOrdersList = document.getElementById('my-orders-list');
    myOrdersList.innerHTML = '';

    const myActiveOrders = orders.filter(
      o => o.assignedTo === currentEmployee.id && (o.status === 'pending' || o.status === 'in_progress')
    );

    if (myActiveOrders.length === 0) {
      renderEmptyState(myOrdersList, 'لا توجد طلبات جارية حالياً.');
    } else {
      myActiveOrders.forEach(order => {
        const card = createOrderCard(order, 'my-orders');
        myOrdersList.appendChild(card);
      });
    }
  } 
  
  else if (activeDashboardTab === 'pending-orders') {
    const pendingList = document.getElementById('pending-orders-list');
    pendingList.innerHTML = '';

    const allPending = orders.filter(o => o.status === 'pending');

    if (allPending.length === 0) {
      renderEmptyState(pendingList, 'لا توجد طلبات معلقة بانتظار البدء.');
    } else {
      allPending.forEach(order => {
        const card = createOrderCard(order, 'pending-orders', allEmployees);
        pendingList.appendChild(card);
      });
    }
  } 
  
  else if (activeDashboardTab === 'completed-orders') {
    const completedList = document.getElementById('completed-orders-list');
    completedList.innerHTML = '';

    const allCompleted = orders.filter(o => o.status === 'completed');

    if (allCompleted.length === 0) {
      renderEmptyState(completedList, 'سجل الطلبات المكتملة فارغ.');
    } else {
      allCompleted.forEach(order => {
        const card = createOrderCard(order, 'completed-orders');
        completedList.appendChild(card);
      });
    }
  }
}

// إنشاء بطاقة الطلب برمجياً
function createOrderCard(order, tabType, employees = []) {
  const card = document.createElement('div');
  card.className = 'order-card glass-panel';

  // صياغة التاريخ والوقت
  const date = new Date(order.createdAt).toLocaleString('ar-SA');
  
  // تحديد اسم الخدمة
  const serviceName = SERVICE_NAMES[order.serviceType] || order.serviceType;

  // هيدر البطاقة
  let headerHtml = `
    <div class="order-card-header">
      <span class="order-card-id">#${order.id}</span>
      <span class="order-card-date">${date}</span>
    </div>
  `;

  // محتوى البطاقة
  let bodyHtml = `
    <div class="order-card-body">
      <div class="order-meta-info">
        <span class="order-meta-label">العميل:</span>
        <span class="order-meta-val">${order.customerName}</span>
      </div>
      <div class="order-meta-info">
        <span class="order-meta-label">وسيلة التواصل:</span>
        <span class="order-meta-val">${order.phone || ''} ${order.phone && order.email ? ' | ' : ''} ${order.email || ''}</span>
      </div>
      <div class="order-meta-info">
        <span class="order-meta-label">الخدمة:</span>
        <span class="order-meta-val" style="color: var(--bg-primary); font-weight: 800;">${serviceName}</span>
      </div>
      
      <div class="order-desc-text">${order.description}</div>
    </div>
  `;

  // الفركشنات والإجراءات بناءً على التبويب
  let actionsHtml = '';
  
  if (tabType === 'my-orders') {
    if (order.status === 'pending') {
      actionsHtml = `
        <div class="order-card-actions">
          <button class="btn-primary" onclick="claimActiveOrder('${order.id}')">
            <i class="fa-solid fa-play"></i>
            <span>استلام الطلب وبدء العمل</span>
          </button>
        </div>
      `;
    } else if (order.status === 'in_progress') {
      actionsHtml = `
        <div class="order-card-actions">
          <button class="btn-primary" onclick="openDeliveryModal('${order.id}')" style="background: var(--bg-primary); color: var(--accent-olive);">
            <i class="fa-solid fa-check-double"></i>
            <span>تسليم العمل للعميل</span>
          </button>
        </div>
      `;
    }
  } 
  
  else if (tabType === 'pending-orders') {
    // الإشارة إلى من تم إسناد هذا الطلب إليه تلقائياً
    const assignedEmp = employees.find(e => e.id === order.assignedTo);
    const assignedName = assignedEmp ? assignedEmp.name : 'غير محدد';
    
    const isAssignedToMe = order.assignedTo === currentEmployee.id;
    const assignText = isAssignedToMe ? 'موزّع عليك تلقائياً' : `موزّع على: ${assignedName}`;
    const tagStyle = isAssignedToMe ? 'color: var(--bg-primary); background: rgba(245, 238, 223, 0.15); border-color: rgba(245, 238, 223, 0.4);' : '';

    actionsHtml = `
      <div class="order-card-actions" style="justify-content: space-between; align-items: center; width: 100%;">
        <span class="assigned-employee-tag" style="${tagStyle}">${assignText}</span>
        <button class="btn-primary" onclick="claimActiveOrder('${order.id}')" style="background: var(--bg-primary); color: var(--accent-olive);">
          <i class="fa-solid fa-hand"></i>
          <span>${isAssignedToMe ? 'استلام وبدء' : 'استلام الطلب بدلاً عنه وتعيينه لي'}</span>
        </button>
      </div>
    `;
  } 
  
  else if (tabType === 'completed-orders') {
    // عرض مخرجات التسليم في الأرشيف
    let filesHtml = '';
    if (order.delivery.files && order.delivery.files.length > 0) {
      filesHtml = `
        <div style="margin-top: 1.5rem;">
          <span class="order-meta-label" style="font-weight: 700; color: var(--accent-olive); margin-bottom: 0.8rem; display: block;"><i class="fa-solid fa-paperclip"></i> المرفقات:</span>
          <div class="attachment-list" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1rem;">
            ${order.delivery.files.map(file => `
              <div class="attachment-item" style="background: transparent; border: 1px solid var(--accent-olive); border-radius: 8px; padding: 0.8rem 1rem; display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 0.85rem; font-weight: 700; color: var(--accent-olive); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 65%;">${file.name}</span>
                <a href="${file.data}" download="${file.name}" class="attachment-link" style="background: var(--accent-olive); color: var(--bg-primary); padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.85rem; text-decoration: none; font-weight: 600;">
                  <i class="fa-solid fa-download"></i> تحميل
                </a>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    const statusText = 'مكتمل ومعتمد';
    const badgeClass = 'status-ready';

    bodyHtml += `
      <div class="delivery-result-box" style="margin-top: 1.5rem; border: none; background: var(--bg-primary); border-radius: 12px; padding: 1.8rem; color: var(--accent-olive);">
        <div class="order-details-item" style="border-bottom: 1px solid rgba(93,110,93,0.15); padding-bottom: 1.2rem; margin-bottom: 1.2rem; flex-wrap: wrap; gap: 1rem;">
          <span class="order-details-label" style="color: var(--accent-olive); font-weight: 800; font-size: 1.15rem;"><i class="fa-solid fa-box-open"></i> تفاصيل التسليم والأرشيف:</span>
          <div style="display:flex; gap:0.8rem; margin-right: auto; flex-wrap: wrap;">
            <span class="status-badge" style="background: var(--accent-olive); color: var(--bg-primary); padding: 0.5rem 1rem; border-radius: 20px; font-weight: 700;">${statusText}</span>
          </div>
        </div>
        <div style="font-size: 1rem; color: var(--text-main); line-height: 1.7; background: rgba(93,110,93,0.05); padding: 1.2rem; border-radius: 8px; border: 1px dashed rgba(93,110,93,0.3);">
          <strong style="color: var(--accent-olive); display: block; margin-bottom: 0.5rem;">ملاحظات التنفيذ:</strong>
          ${order.delivery.note || 'لا توجد رسالة مرفقة.'}
        </div>
        ${filesHtml}
      </div>
    `;
  }

  card.innerHTML = headerHtml + bodyHtml + actionsHtml;
  return card;
}

// عرض رسالة فارغة عند عدم وجود طلبات
function renderEmptyState(container, message) {
  container.innerHTML = `
    <div class="empty-state glass-panel">
      <div class="empty-state-icon">
        <i class="fa-solid fa-folder-open"></i>
      </div>
      <p>${message}</p>
    </div>
  `;
}

// استلام الموظف للطلب والبدء بالعمل
async function claimActiveOrder(orderId) {
  if (!currentEmployee) return;

  const updatedOrder = await claimOrder(orderId, currentEmployee.id);
  if (updatedOrder) {
    showToast(`تم استلام الطلب #${orderId} وبدء التنفيذ بنجاح`, 'success');
    
    // التبديل التلقائي لتبويب "طلباتي الحالية" لرؤيته والعمل عليه
    switchDashboardTab('my-orders');
  } else {
    showToast('حدث خطأ أثناء استلام الطلب، يرجى المحاولة لاحقاً', 'error');
  }
}

// فتح نافذة تسليم العمل للعميل
function openDeliveryModal(orderId) {
  selectedOrderIdForDelivery = orderId;
  selectedFilesArray = [];

  document.getElementById('delivery-order-id-display').innerText = `#${orderId}`;
  document.getElementById('delivery-note').value = '';
  document.getElementById('delivery-files').value = '';
  document.getElementById('file-upload-preview').innerHTML = '';

  const modal = document.getElementById('delivery-modal');
  modal.classList.add('active');
}

// إغلاق نافذة التسليم
function closeDeliveryModal() {
  const modal = document.getElementById('delivery-modal');
  modal.classList.remove('active');
}

// إعداد ميزة السحب والإفلات للملفات والمجلدات
function initDragAndDrop() {
  const dropZone = document.getElementById('drop-zone');
  if (!dropZone) return;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => {
      dropZone.style.borderColor = 'var(--accent-gold)';
      dropZone.style.backgroundColor = 'rgba(245, 238, 223, 0.1)';
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, () => {
      dropZone.style.borderColor = 'rgba(93, 110, 93, 0.3)';
      dropZone.style.backgroundColor = 'var(--bg-primary)';
    }, false);
  });

  dropZone.addEventListener('drop', async (e) => {
    const filesToUpload = [];
    if (e.dataTransfer && e.dataTransfer.items) {
      const items = Array.from(e.dataTransfer.items);
      for (const item of items) {
        if (item.kind === 'file') {
          const entry = item.webkitGetAsEntry();
          if (entry) {
            await scanFiles(entry, filesToUpload);
          }
        }
      }
    } else if (e.dataTransfer && e.dataTransfer.files) {
      filesToUpload.push(...Array.from(e.dataTransfer.files));
    }
    
    if (filesToUpload.length > 0) {
      handleFileSelection(filesToUpload);
    }
  });
}

// قراءة الملفات من المجلدات المتداخلة
async function scanFiles(entry, fileList) {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(file => {
        if (entry.fullPath) {
          file.fullPath = entry.fullPath;
        }
        fileList.push(file);
        resolve();
      });
    });
  } else if (entry.isDirectory) {
    const dirReader = entry.createReader();
    const entries = await new Promise((resolve) => {
      dirReader.readEntries(results => resolve(results));
    });
    for (const childEntry of entries) {
      await scanFiles(childEntry, fileList);
    }
  }
}

// معالجة اختيار الملفات وتوليدها بصيغة Base64 ورفعها لـ Supabase
async function handleFileSelection(eventOrFiles) {
  const previewContainer = document.getElementById('file-upload-preview');
  
  let files = [];
  if (Array.isArray(eventOrFiles)) {
    files = eventOrFiles; // من السحب والإفلات
  } else if (eventOrFiles && eventOrFiles.target) {
    files = Array.from(eventOrFiles.target.files); // من الضغط على الزر
  } else {
    const filesInput = document.getElementById('delivery-files');
    if (filesInput && filesInput.files) files = Array.from(filesInput.files);
  }

  if (!files || files.length === 0) return;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    // استخدام المسار الكامل للحفاظ على هيكل المجلد إذا تم السحب
    const uploadName = file.fullPath ? file.fullPath.replace(/^\//, '') : file.name;

    // إظهار توست لبدء الرفع
    showToast(`جاري رفع الملف "${uploadName}"...`, 'info');

    try {
      // إزالة الأحرف العربية والرموز غير المدعومة في Supabase Storage (استبدالها بـ _)
      const safeUploadName = uploadName.replace(/[^\w.\-\/]/g, '_');
      const fileName = `${selectedOrderIdForDelivery}/${Date.now()}_${safeUploadName}`;
      
      const { data: uploadData, error: uploadError } = await _supabase.storage
        .from('delivery-files')
        .upload(fileName, file);

      if (uploadError) {
        console.error('Error uploading file to Supabase:', uploadError);
        showToast(`فشل رفع الملف "${uploadName}"`, 'error');
        continue;
      }

      // الحصول على الرابط العام للملف
      const { data: publicUrlData } = _supabase.storage
        .from('delivery-files')
        .getPublicUrl(fileName);
      const publicUrl = publicUrlData.publicUrl;
      
      const fileObject = {
        name: uploadName,
        type: file.type || 'application/octet-stream',
        data: publicUrl,
        storagePath: fileName
      };

      selectedFilesArray.push(fileObject);

      // إنشاء حاوية المعاينة وزر الحذف
      const wrapper = document.createElement('div');
      wrapper.style.position = 'relative';
      wrapper.style.display = 'inline-block';
      wrapper.style.margin = '5px';

      const removeBtn = document.createElement('button');
      removeBtn.innerHTML = '&times;';
      removeBtn.style.position = 'absolute';
      removeBtn.style.top = '-5px';
      removeBtn.style.right = '-5px';
      removeBtn.style.backgroundColor = '#e53e3e';
      removeBtn.style.color = 'white';
      removeBtn.style.border = 'none';
      removeBtn.style.borderRadius = '50%';
      removeBtn.style.width = '20px';
      removeBtn.style.height = '20px';
      removeBtn.style.cursor = 'pointer';
      removeBtn.style.fontSize = '14px';
      removeBtn.style.lineHeight = '1';
      removeBtn.style.zIndex = '10';
      
      removeBtn.onclick = async () => {
        wrapper.remove();
        const index = selectedFilesArray.indexOf(fileObject);
        if (index > -1) selectedFilesArray.splice(index, 1);
        
        // حذف من Supabase Storage لتوفير المساحة
        try {
          await _supabase.storage.from('delivery-files').remove([fileName]);
        } catch(e) { console.error('Error removing file:', e); }
      };

      // إضافة معاينة مرئية في الواجهة
      if (file.type && file.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = publicUrl;
        img.className = 'preview-thumbnail';
        img.title = file.name;
        wrapper.appendChild(img);
      } else {
        const fileThumb = document.createElement('div');
        fileThumb.className = 'preview-thumbnail-file';
        fileThumb.innerHTML = `
          <i class="fa-solid fa-file-arrow-up" style="font-size: 1.2rem; color: var(--accent-turquoise);"></i>
          <span style="font-size:0.6rem; display:block; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; width:100%; direction:ltr;">${file.name}</span>
        `;
        fileThumb.title = file.name;
        wrapper.appendChild(fileThumb);
      }
      
      wrapper.appendChild(removeBtn);
      previewContainer.appendChild(wrapper);

      showToast(`تم رفع الملف "${file.name}" بنجاح!`, 'success');
    } catch (e) {
      console.error('فشل معالجة ورفع الملف:', e);
      showToast('خطأ أثناء رفع الملف للسيرفر', 'error');
    }
  }
}

// إرسال وتسليم الخدمة
async function submitDelivery() {
  const note = document.getElementById('delivery-note').value.trim();

  const deliveryData = {
    note: note,
    files: selectedFilesArray
  };

  // إنهاء العمل والتحديث في Supabase
  const updatedOrder = await deliverOrder(selectedOrderIdForDelivery, deliveryData);

  if (updatedOrder) {
    showToast(`تم تسليم العمل للطلب #${selectedOrderIdForDelivery} وإتاحته للعميل بنجاح!`, 'success');
    closeDeliveryModal();
    
    // تحديث البيانات في الواجهة
    await loadAndRenderOrders();
  } else {
    showToast('حدث خطأ أثناء تسليم الخدمة، حاول مرة أخرى', 'error');
  }
}

// بدء التحديث التلقائي للوحة التحكم
function startDashboardAutoRefresh() {
  stopDashboardAutoRefresh();
  dbRefreshInterval = setInterval(async () => {
    if (currentEmployee) {
      console.log('تحديث لوحة تحكم الموظف تلقائياً من Supabase...');
      await loadAndRenderOrders();
    }
  }, 5000);
}

function stopDashboardAutoRefresh() {
  if (dbRefreshInterval) {
    clearInterval(dbRefreshInterval);
    dbRefreshInterval = null;
  }
}

// إظهار إشعار منبثق (Toast)
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `alert-toast ${type}`;
  
  let icon = '<i class="fa-solid fa-info-circle"></i>';
  if (type === 'success') icon = '<i class="fa-solid fa-circle-check"></i>';
  if (type === 'error') icon = '<i class="fa-solid fa-triangle-exclamation"></i>';

  toast.innerHTML = `${icon} <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// تبديل إظهار/إخفاء كلمة المرور
function togglePasswordVisibility() {
  const passInput = document.getElementById('login-password');
  const toggleIcon = document.getElementById('password-toggle-icon');
  
  if (passInput.type === 'password') {
    passInput.type = 'text';
    toggleIcon.className = 'fa-solid fa-eye-slash';
  } else {
    passInput.type = 'password';
    toggleIcon.className = 'fa-solid fa-eye';
  }
}
