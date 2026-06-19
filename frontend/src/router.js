// Router configuration
const routes = {
  '/login': 'login.html',
  '/register': 'register.html',
  '/student-dashboard': 'student_dashboard.html',
  '/admin-dashboard': 'admin_dashboard.html'
};

// Router object
export const router = {
  // Current route
  currentRoute: null,

  // Navigate to a new route
  navigate(path) {
    if (routes[path]) {
      this.currentRoute = path;
      this.loadPage(routes[path]);
      window.history.pushState({ path }, '', path);
    }
  },

  // Load page content
  async loadPage(page) {
    try {
      const response = await fetch(`/pages/${page}`);
      if (!response.ok) throw new Error('Page not found');
      
      const content = await response.text();
      document.getElementById('app').innerHTML = content;
      
      // Initialize page-specific scripts
      this.initializePageScripts(page);
    } catch (error) {
      console.error('Error loading page:', error);
      // Redirect to login page on error
      this.navigate('/login');
    }
  },

  // Initialize page-specific scripts
  initializePageScripts(page) {
    // Load page-specific JavaScript if it exists
    const scriptPath = `/js/${page.replace('.html', '.js')}`;
    const script = document.createElement('script');
    script.src = scriptPath;
    script.type = 'module';
    document.body.appendChild(script);
  }
};

// Handle browser back/forward buttons
window.addEventListener('popstate', (event) => {
  if (event.state && event.state.path) {
    router.navigate(event.state.path);
  }
}); 