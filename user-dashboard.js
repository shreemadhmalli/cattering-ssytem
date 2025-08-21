// ========= Firebase Config =========
const firebaseConfig = {
  apiKey: "AIzaSyDHlQg57t0sBZ9BXYjydkv8qi3TfqBiUCk",
  authDomain: "cattering-system.firebaseapp.com",
  projectId: "cattering-system",
  storageBucket: "cattering-system.appspot.com",
  messagingSenderId: "1054711753214",
  appId: "1:1054711753214:web:9b0b818e758ba90a03c78af",
  measurementId: "G-GJQ9JLYELF"
};
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

// ========= Enable offline persistence =========
db.enablePersistence().catch(err => {
  if (err.code === 'failed-precondition') {
    console.warn('⚠ Persistence enabled only in one tab at a time.');
  } else if (err.code === 'unimplemented') {
    console.warn('⚠ Persistence not supported in this browser.');
  }
});

// ========= Retry helper (increased retries to 7) =========
async function fetchCollectionWithRetry(qRef, retries = 7) {
  try {
    return await qRef.get();
  } catch (err) {
    if (err.message.includes('offline') && retries > 0) {
      console.warn(`⚠ Firestore offline, retrying in 2s... attempts left: ${retries}`);
      msg.style.color = "#555";
      msg.textContent = "Connecting to server... retrying";
      await new Promise(res => setTimeout(res, 2000));
      return fetchCollectionWithRetry(qRef, retries - 1);
    }
    throw err;
  }
}

// ========= DOM Elements =========
const form = document.getElementById('product-form');
const msg = document.getElementById('message');
const allOrdersContainer = document.getElementById('all-orders');

// ========= Upload Product =========
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (!auth.currentUser) {
    msg.style.color = 'red';
    msg.textContent = '⚠ You must be logged in.';
    return;
  }

  const name = document.getElementById('product-name').value.trim();
  const description = document.getElementById('product-description').value.trim();
  const price = Number(document.getElementById('product-price').value);
  const type = document.getElementById('product-type').value.trim();
  const file = document.getElementById('product-image').files[0];

  // ===== Validation =====
  if (!name || !description || !type || !file || price <= 0) {
    msg.style.color = 'red';
    msg.textContent = '⚠ Please fill all fields with valid data.';
    return;
  }

  msg.style.color = '#444';
  msg.textContent = '⏳ Uploading product...';
  form.querySelector('button[type="submit"]').disabled = true; // prevent double click

  try {
    // Upload image to Firebase Storage
    const filePath = `user-product-images/${auth.currentUser.uid}/${Date.now()}-${file.name}`;
    const snap = await storage.ref(filePath).put(file);
    const url = await snap.ref.getDownloadURL();

    // Store product doc in Firestore
    await db.collection('products').add({
      name,
      description,
      price,
      type,
      imageUrl: url, 
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      uploaderId: auth.currentUser.uid
    });

    form.reset();
    msg.style.color = 'green';
    msg.textContent = '✅ Product uploaded successfully!';

    // Optional: auto-clear success message
    setTimeout(() => {
      msg.textContent = '';
    }, 3000);

    // Optional: toast popup
    showToast('✅ Product details uploaded');

  } catch (err) {
    console.error(err);
    msg.style.color = 'red';
    msg.textContent = `⚠ ${err.message}`;
  } finally {
    form.querySelector('button[type="submit"]').disabled = false;
  }
});

// ========= Simple toast message =========
function showToast(message) {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.position = 'fixed';
  toast.style.bottom = '20px';
  toast.style.right = '20px';
  toast.style.background = '#4CAF50';
  toast.style.color = 'white';
  toast.style.padding = '10px 16px';
  toast.style.borderRadius = '6px';
  toast.style.boxShadow = '0 2px 10px rgba(0,0,0,0.2)';
  toast.style.zIndex = '9999';
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3000);
}

// ========= Load ALL Orders =========
function loadAllOrders() {
  fetchCollectionWithRetry(
    db.collection('orders').orderBy('createdAt', 'desc')
  )
    .then(snapshot => {
      allOrdersContainer.innerHTML = '';
      if (snapshot.empty) {
        allOrdersContainer.textContent = 'No orders found.';
        return;
      }
      snapshot.forEach(doc => {
        const o = doc.data();
        const div = document.createElement('div');
        div.className = 'order-card';
        div.innerHTML = `
          <b>Order ID:</b> ${doc.id}<br/>
          <b>User ID:</b> ${o.userId}<br/>
          <b>Items:</b> ${(o.items || []).map(i => i.name).join(', ')}<br/>
          <b>Total:</b> ₹${o.total || 0}<br/>
          <b>Date:</b> ${o.createdAt ? new Date(o.createdAt.seconds * 1000).toLocaleString() : 'N/A'}
        `;
        allOrdersContainer.appendChild(div);
      });
    })
    .catch(err => {
      allOrdersContainer.textContent = '⚠ Error loading orders.';
      console.error(err);
    });
}

// ========= Auth Check & Initial Load =========
auth.onAuthStateChanged(user => {
  if (!user) {
    window.location.href = 'index.html';
  } else {
    loadAllOrders();
  }
});
