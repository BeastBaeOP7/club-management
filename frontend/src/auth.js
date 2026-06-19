// Authentication module
export const auth = {
  // Current user
  currentUser: null,

  // Check if user is logged in
  isLoggedIn() {
    return this.currentUser !== null;
  },

  // Get user role
  getUserRole() {
    return this.currentUser?.role || null;
  },

  // Login user
  async login(email, password, role) {
    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password, role })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Login failed');
      }

      const data = await response.json();
      this.currentUser = {
        id: data.id,
        email: data.email,
        role: data.role,
        name: data.name
      };

      // Store user data in session storage
      sessionStorage.setItem('user', JSON.stringify(this.currentUser));
      
      return this.currentUser;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  },

  // Register new user
  async register(userData) {
    try {
      const response = await fetch('http://localhost:5000/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(userData)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Registration failed');
      }

      return await response.json();
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  },

  // Logout user
  logout() {
    this.currentUser = null;
    sessionStorage.removeItem('user');
  },

  // Initialize auth state from session storage
  initialize() {
    const storedUser = sessionStorage.getItem('user');
    if (storedUser) {
      this.currentUser = JSON.parse(storedUser);
    }
  }
};

// Initialize auth state when module loads
auth.initialize(); 