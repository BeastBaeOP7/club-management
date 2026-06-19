import './index.css';

// Import necessary modules
import { router } from './router.js';
import { auth } from './auth.js';

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
  // Check if user is already logged in
  const currentUser = auth.getCurrentUser();
  
  if (currentUser) {
    // Redirect to appropriate dashboard based on role
    if (currentUser.role === 'admin') {
      router.navigate('/admin-dashboard');
    } else {
      router.navigate('/student-dashboard');
    }
  } else {
    // Show login page if not logged in
    router.navigate('/login');
  }
});

// Handle navigation
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-navigate]')) {
    e.preventDefault();
    const path = e.target.getAttribute('data-navigate');
    router.navigate(path);
  }
});

// Handle logout
document.addEventListener('click', (e) => {
  if (e.target.matches('[data-logout]')) {
    e.preventDefault();
    auth.logout();
    router.navigate('/login');
  }
});

// Add any global JavaScript functionality here
console.log('ClubConnect application initialized'); 