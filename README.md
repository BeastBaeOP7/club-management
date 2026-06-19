# Club Management System

A web-based application for managing student clubs, events, and registrations. Built with Node.js, Express, SQLite, and vanilla JavaScript.

## Features

- User Authentication (Student & Faculty)
- Event Management
- Event Registration
- User Dashboard
- Admin Dashboard

## Prerequisites

- Node.js (v14 or higher)
- npm (Node Package Manager)
- Python 3.x (for frontend server)
- Modern web browser

## Project Structure

```
clubmanagement/
├── backend/          # Node.js backend server
├── frontend/         # Frontend files
└── README.md         # This file
```

## Setup Instructions

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the backend server:
   ```bash
   npm run dev
   ```
   The backend server will run on `http://localhost:5000`

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Start the frontend server using one of these methods:

   **Method 1 - Using Python's HTTP server:**
   ```bash
   python -m http.server 8000
   ```
   Then open `http://localhost:8000/login.html`

   **Method 2 - Using Live Server in VS Code:**
   - Install "Live Server" extension in VS Code
   - Right-click on `login.html`
   - Select "Open with Live Server"
   - It will open at `http://localhost:5500`

## Usage

1. **Registration**
   - Students can register with:
     - Username
     - Email
     - Password (min 8 characters)
     - Student ID (numbers only)
     - Department (letters only)
   - Faculty can register with:
     - Username
     - Email
     - Password (min 8 characters)
     - Faculty ID (numbers only)

2. **Login**
   - Use your registered email and password
   - You'll be redirected to the appropriate dashboard

3. **Features**
   - Students can:
     - View events
     - Register for events
     - View their registrations
   - Faculty can:
     - Create events
     - View all events
     - View event registrations
     - Manage events

## Troubleshooting

1. **Backend Issues**
   - Ensure Node.js and npm are installed
   - Check if port 5000 is available
   - Verify all dependencies are installed

2. **Frontend Issues**
   - Make sure the backend server is running
   - Check browser console for errors
   - Ensure CORS is properly configured

3. **Database Issues**
   - The SQLite database is automatically created
   - Check if the database file exists in the backend directory

## Security Notes

- Passwords are hashed before storage
- Input validation is implemented on both frontend and backend
- CORS is configured for security
- SQL injection prevention is implemented

## Support

For any issues or questions, please check the error logs and ensure all prerequisites are met. 