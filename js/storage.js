/**
 * storage.js - نظام إدارة التخزين السحابي عبر Supabase
 */

const supabaseUrl = 'https://hkoxfavklechepbehepk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhrb3hmYXZrbGVjaGVwYmVoZXBrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3ODk1NzQsImV4cCI6MjA5NzM2NTU3NH0.VL3ZKveTBxUqlWLJMiQ11flNBIO8Lm9rwTKojIln-j8';
const _supabase = window.supabase ? window.supabase.createClient(supabaseUrl, supabaseKey) : null;

// تهيئة البيانات
function initializeStorage() {
  console.log('تم تهيئة الاتصال بـ Supabase.');
}

// دالة لجلب جميع الموظفين من قاعدة البيانات
async function getAllEmployees() {
  if (!_supabase) return [];
  const { data, error } = await _supabase.from('employees').select('*');
  if (error) {
    console.error('Error fetching employees:', error);
    return [];
  }
  return data;
}

// تحديث حالة نشاط الموظف الحالي
async function updateEmployeeActivity(empId, statusWithTimestamp) {
  if (!_supabase || !empId) return;
  try {
    await _supabase.from('employees').update({ status: statusWithTimestamp }).eq('id', empId);
  } catch (e) {
    console.error('Error updating activity:', e);
  }
}

// جلب كل الطلبات
async function getAllOrders() {
  if (!_supabase) return [];
  const { data, error } = await _supabase
    .from('orders')
    .select('*')
    .order('createdAt', { ascending: false });
  if (error) {
    console.error('Error fetching orders:', error);
    return [];
  }
  return data;
}

// جلب طلب محدد بواسطة المعرف
async function getOrderById(orderId) {
  if (!_supabase) return null;
  const { data, error } = await _supabase
    .from('orders')
    .select('*')
    .eq('id', orderId);
  if (error || !data || data.length === 0) {
    return null;
  }
  return data[0];
}

// إضافة طلب جديد وتوزيع الموظف تلقائياً
async function createNewOrder(orderData) {
  if (!_supabase) return null;

  // جلب الموظفين لتعيين الطلب تلقائياً
  const employees = await getAllEmployees();
  
  // البحث عن آخر موظف تم تعيين طلب له من خلال آخر طلب تم إنشاؤه
  const { data: latestOrders } = await _supabase
    .from('orders')
    .select('assignedTo')
    .order('createdAt', { ascending: false })
    .limit(1);

  let lastAssignedTo = '';
  if (latestOrders && latestOrders.length > 0) {
    lastAssignedTo = latestOrders[0].assignedTo;
  }

  const assignedEmpId = assignOrderToEmployee(employees, lastAssignedTo);
  
  const newOrder = {
    id: 'ORD-' + Math.floor(100000 + Math.random() * 900000),
    customerName: orderData.customerName,
    phone: orderData.phone || '',
    email: orderData.email || '',
    serviceType: orderData.serviceType,
    description: orderData.description,
    status: 'pending',
    assignedTo: assignedEmpId,
    createdAt: new Date().toISOString(),
    delivery: null
  };

  const { data, error } = await _supabase
    .from('orders')
    .insert([newOrder])
    .select();

  if (error) {
    console.error('Error creating order in Supabase:', error);
    return null;
  }
  return data[0];
}

// خوارزمية التناوب لتوزيع الطلبات
function assignOrderToEmployee(employees, lastAssignedTo) {
  if (!employees || employees.length === 0) return '';
  const empA = employees.find(e => e.id === 'emp_a') || employees[0];
  const empB = employees.find(e => e.id === 'emp_b') || employees[1] || empA;

  const isAAvailable = empA.status && empA.status.startsWith('available');
  const isBAvailable = empB.status && empB.status.startsWith('available');

  if ((isAAvailable && isBAvailable) || (!isAAvailable && !isBAvailable)) {
    if (lastAssignedTo === 'emp_a') {
      return empB.id;
    } else {
      return empA.id;
    }
  }

  if (isAAvailable) {
    return empA.id;
  } else {
    return empB.id;
  }
}

// تسجيل دخول الموظف
async function loginEmployee(username, password) {
  if (!_supabase) {
    alert('خطأ: مكتبة Supabase لم يتم تحميلها بشكل صحيح (قد يكون بسبب انقطاع الإنترنت)');
    return null;
  }
  const { data, error } = await _supabase
    .from('employees')
    .select('*')
    .eq('username', username.toLowerCase().trim())
    .eq('password', password.trim());

  if (error) {
    console.error('Login database error:', error);
    alert('خطأ في قاعدة البيانات من Supabase: ' + error.message + '\nالتفاصيل: ' + error.details);
    return null;
  }

  if (!data || data.length === 0) {
    console.log('No matching credentials in Supabase employees table.');
    return null;
  }
  
  const employee = data[0];
  sessionStorage.setItem('current_employee_id', employee.id);
  return employee;
}

// جلب الموظف الحالي
async function getCurrentEmployee() {
  const empId = sessionStorage.getItem('current_employee_id');
  if (!empId || !_supabase) return null;
  
  const { data, error } = await _supabase
    .from('employees')
    .select('*')
    .eq('id', empId);

  if (error || !data || data.length === 0) {
    return null;
  }
  return data[0];
}

// تسجيل الخروج
function logoutEmployee() {
  sessionStorage.removeItem('current_employee_id');
}

// تحديث حالة الموظف
async function toggleEmployeeStatus(empId, isAvailable) {
  if (!_supabase) return null;
  const baseStatus = isAvailable ? 'available' : 'busy';
  const statusWithTimestamp = baseStatus + '_' + new Date().getTime();
  
  const { data, error } = await _supabase
    .from('employees')
    .update({ status: statusWithTimestamp })
    .eq('id', empId)
    .select();

  if (error || !data || data.length === 0) {
    return null;
  }
  return data[0];
}

// استلام الطلب وبدء العمل
async function claimOrder(orderId, empId) {
  if (!_supabase) return null;
  const { data, error } = await _supabase
    .from('orders')
    .update({ status: 'in_progress', assignedTo: empId })
    .eq('id', orderId)
    .select();

  if (error || !data || data.length === 0) {
    return null;
  }
  return data[0];
}

// تسليم العمل للعميل
async function deliverOrder(orderId, deliveryData) {
  if (!_supabase) return null;
  const { data, error } = await _supabase
    .from('orders')
    .update({
      status: 'completed',
      delivery: {
        note: deliveryData.note || '',
        files: deliveryData.files || []
      }
    })
    .eq('id', orderId)
    .select();

  if (error || !data || data.length === 0) {
    return null;
  }
  return data[0];
}

// دالة مساعدة لتحويل الملفات المرفوعة إلى Base64
function convertFileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}
