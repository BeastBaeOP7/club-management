const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const app = express();

// CORS configuration
app.use(cors({
    origin: [
        'http://localhost:5000',
        'http://127.0.0.1:5500',
        'http://127.0.0.1:5501',
        'http://127.0.0.1:5502',
        'http://127.0.0.1:5503',
        'http://127.0.0.1:5504',
        'http://localhost:5500',
        'http://localhost:5501',
        'http://localhost:5502',
        'http://localhost:5503',
        'http://localhost:5504',
        'http://localhost:5173',
        'http://127.0.0.1:5173'
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
}));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from the frontend directory
app.use(express.static(path.join(__dirname, '../frontend')));

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        message: 'Internal server error',
        error: err.message
    });
});

// JWT Secret Key
const JWT_SECRET = 'your-secret-key'; // In production, use environment variable

// SQLite database setup
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) {
        console.error('Error connecting to the database:', err);
        return;
    }
    console.log('Connected to the SQLite database.');
    
    // Create tables if they don't exist
    const createTables = [
        `CREATE TABLE IF NOT EXISTS Users (
            UserID INTEGER PRIMARY KEY AUTOINCREMENT,
            Username TEXT UNIQUE NOT NULL,
            Password TEXT NOT NULL,
            Role TEXT NOT NULL,
            Email TEXT UNIQUE NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS Faculty (
            FacultyID INTEGER PRIMARY KEY,
            Name TEXT NOT NULL,
            Email TEXT UNIQUE NOT NULL,
            FOREIGN KEY (FacultyID) REFERENCES Users(UserID)
        )`,
        `CREATE TABLE IF NOT EXISTS Clubs (
            ClubID INTEGER PRIMARY KEY AUTOINCREMENT,
            ClubName TEXT NOT NULL,
            FacultyAdvisor INTEGER NOT NULL,
            Domain TEXT,
            FOREIGN KEY (FacultyAdvisor) REFERENCES Faculty(FacultyID)
        )`
    ];

    createTables.forEach(query => {
        db.run(query, (err) => {
            if (err) {
                console.error('Error creating table:', err);
            } else {
                console.log('Table created/verified successfully');
            }
        });
    });
});

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).send({ message: 'Access denied' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).send({ message: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Register endpoint
app.post('/register', async (req, res) => {
    const { Username, Email, Password, Role, StudentID, Department, FacultyID } = req.body;

    console.log('Registration attempt with data:', { 
        Username, 
        Email, 
        Role,
        Password: Password ? '***' : 'missing' 
    });

    try {
        // Validate required fields
        if (!Username || !Email || !Password || !Role) {
            return res.status(400).json({ 
                message: 'All fields are required',
                received: {
                    Username: Username || 'missing',
                    Email: Email || 'missing',
                    Password: Password ? '***' : 'missing',
                    Role: Role || 'missing'
                }
            });
        }

        // Validate password length
        if (Password.length < 8) {
            return res.status(400).json({ 
                message: 'Password must be at least 8 characters long'
            });
        }

        // Validate role-specific fields
        if (Role === 'student') {
            if (!StudentID || !Department) {
                return res.status(400).json({ 
                    message: 'Student ID and Department are required for students'
                });
            }

            // Validate Student ID (numbers only)
            if (!/^\d+$/.test(StudentID)) {
                return res.status(400).json({ 
                    message: 'Student ID must contain only numbers'
                });
            }

            // Validate Department (letters only)
            if (!/^[A-Za-z ]+$/.test(Department)) {
                return res.status(400).json({ 
                    message: 'Department must contain only letters'
                });
            }
        } else if (Role === 'admin') {
            if (!FacultyID) {
                return res.status(400).json({ 
                    message: 'Faculty ID is required for faculty members'
                });
            }

            // Validate Faculty ID (numbers only)
            if (!/^\d+$/.test(FacultyID)) {
                return res.status(400).json({ 
                    message: 'Faculty ID must contain only numbers'
                });
            }
        }

        // Check if email already exists
        const emailCheck = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM Users WHERE Email = ?', [Email], (err, row) => {
                if (err) {
                    console.error('Error checking email:', err);
                    reject(err);
                } else {
                    console.log('Email check result:', row ? 'Exists' : 'Available');
                    resolve(row);
                }
            });
        });

        if (emailCheck) {
            console.log('Email already exists:', Email);
            return res.status(400).json({ message: 'Email already registered' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(Password, 10);
        console.log('Password hashed successfully');

        // Start transaction
        await new Promise((resolve, reject) => {
            db.run('BEGIN TRANSACTION', (err) => {
                if (err) {
                    console.error('Error starting transaction:', err);
                    reject(err);
                } else {
                    console.log('Transaction started');
                    resolve();
                }
            });
        });

        try {
            // Create user record
            const userResult = await new Promise((resolve, reject) => {
                const sql = 'INSERT INTO Users (Username, Email, Password, Role) VALUES (?, ?, ?, ?)';
                const params = [Username, Email, hashedPassword, Role];
                
                console.log('Creating user with SQL:', sql);
                console.log('Parameters:', { ...params, Password: '***' });

                db.run(sql, params, function(err) {
                    if (err) {
                        console.error('Error creating user:', err);
                        reject(err);
                    } else {
                        console.log('User created successfully, ID:', this.lastID);
                        resolve(this);
                    }
                });
            });
            const userId = userResult.lastID;

            // If role is admin, create faculty record
            if (Role === 'admin') {
                await new Promise((resolve, reject) => {
                    const sql = 'INSERT INTO Faculty (FacultyID, Name, Email) VALUES (?, ?, ?)';
                    const params = [userId, Username, Email];
                    
                    console.log('Creating faculty with SQL:', sql);
                    console.log('Parameters:', params);

                    db.run(sql, params, (err) => {
                        if (err) {
                            console.error('Error creating faculty:', err);
                            reject(err);
                        } else {
                            console.log('Faculty created successfully');
                            resolve();
                        }
                    });
                });
            }

            // Commit transaction
            await new Promise((resolve, reject) => {
                db.run('COMMIT', (err) => {
                    if (err) {
                        console.error('Error committing transaction:', err);
                        reject(err);
                    } else {
                        console.log('Transaction committed successfully');
                        resolve();
                    }
                });
            });

            // Generate JWT token
            const token = jwt.sign(
                {
                    UserID: userId,
                    Email: Email,
                    Role: Role,
                    FacultyID: Role === 'admin' ? userId : null
                },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            console.log('Registration successful for:', Email);
            res.status(201).json({ 
                message: 'Registration successful', 
                token,
                user: {
                    id: userId,
                    email: Email,
                    role: Role,
                    name: Username
                }
            });
        } catch (error) {
            // Rollback transaction on error
            console.error('Error during registration, rolling back:', error);
            await new Promise((resolve, reject) => {
                db.run('ROLLBACK', (err) => {
                    if (err) {
                        console.error('Error rolling back transaction:', err);
                        reject(err);
                    } else {
                        console.log('Transaction rolled back successfully');
                        resolve();
                    }
                });
            });
            throw error;
        }
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ 
            message: 'Error during registration',
            error: error.message,
            stack: error.stack
        });
    }
});

// Login endpoint
app.post('/login', async (req, res) => {
    const { Email, Password, Role } = req.body;
    
    console.log('Login attempt:', { Email, Role }); // Log the attempt (without password)
    
    try {
        // Find user by email
        const user = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM Users WHERE Email = ?', [Email], (err, row) => {
                if (err) {
                    console.error('Database error during login:', err);
                    reject(err);
                } else {
                    console.log('User found:', row ? 'Yes' : 'No');
                    resolve(row);
                }
            });
        });

        if (!user) {
            console.log('User not found:', Email);
            return res.status(400).json({ message: 'Invalid email or password' });
        }

        // Verify password
        const validPassword = await bcrypt.compare(Password, user.Password);
        console.log('Password validation:', validPassword ? 'Success' : 'Failed');
        
        if (!validPassword) {
            console.log('Invalid password for user:', Email);
            return res.status(400).json({ message: 'Invalid email or password' });
        }

        // Verify role
        if (user.Role !== Role) {
            console.log('Role mismatch:', { expected: Role, actual: user.Role });
            return res.status(400).json({ message: `This account is registered as a ${user.Role}, not a ${Role}` });
        }

        // Get additional user data based on role
        let additionalData = {};
        if (Role === 'admin') {
            const faculty = await new Promise((resolve, reject) => {
                db.get('SELECT * FROM Faculty WHERE FacultyID = ?', [user.UserID], (err, row) => {
                    if (err) {
                        console.error('Error fetching faculty data:', err);
                        reject(err);
                    } else {
                        console.log('Faculty data found:', row ? 'Yes' : 'No');
                        resolve(row);
                    }
                });
            });
            if (faculty) {
                additionalData = {
                    FacultyID: faculty.FacultyID,
                    Name: faculty.Name
                };
            }
        }

        // Generate JWT token
        const token = jwt.sign(
            {
                UserID: user.UserID,
                Email: user.Email,
                Role: user.Role,
                ...additionalData
            },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        console.log('Login successful for user:', Email);
        res.json({ 
            token,
            user: {
                id: additionalData.FacultyID || user.UserID,
                email: user.Email,
                role: user.Role,
                name: additionalData.Name || user.Username
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Error during login' });
    }
});

// Get student by ID
app.get('/students/:id', (req, res) => {
    const { id } = req.params;
    
    db.get('SELECT * FROM Students WHERE StudentID = ?', [id], (err, student) => {
        if (err) {
            res.status(500).send({ message: 'Error fetching student' });
            return;
        }
        if (!student) {
            res.status(404).send({ message: 'Student not found' });
            return;
        }
        res.json(student);
    });
});

// Update student
app.put('/students/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    const { Name, Email, Department } = req.body;
    
    db.run('UPDATE Students SET Name = ?, Email = ?, Department = ? WHERE StudentID = ?',
        [Name, Email, Department, id],
        function(err) {
            if (err) {
                res.status(500).send({ message: 'Error updating student' });
                return;
            }
            if (this.changes === 0) {
                res.status(404).send({ message: 'Student not found' });
                return;
            }
            res.send({ message: 'Student updated successfully' });
        }
    );
});

// Delete student
app.delete('/students/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.run('DELETE FROM Students WHERE StudentID = ?', [id], function(err) {
        if (err) {
            res.status(500).send({ message: 'Error deleting student' });
            return;
        }
        if (this.changes === 0) {
            res.status(404).send({ message: 'Student not found' });
            return;
        }
        res.send({ message: 'Student deleted successfully' });
    });
});

// Get club members
app.get('/clubs/:id/members', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.all(`
        SELECT 
            u.UserID,
            u.Username,
            u.Email,
            m.Role,
            m.JoinDate
        FROM Memberships m
        JOIN Users u ON m.StudentID = u.UserID
        WHERE m.ClubID = ?
    `, [id], (err, members) => {
        if (err) {
            console.error('Error fetching club members:', err);
            return res.status(500).json({ message: 'Error fetching club members' });
        }
        res.json(members);
    });
});

// Get student's clubs
app.get('/students/:id/clubs', (req, res) => {
    const { id } = req.params;
    
    db.all(`
        SELECT c.*, m.Role, m.JoinDate 
        FROM Clubs c
        JOIN Memberships m ON c.ClubID = m.ClubID
        WHERE m.StudentID = ?
    `, [id], (err, clubs) => {
        if (err) {
            res.status(500).send({ message: 'Error fetching student clubs' });
            return;
        }
        res.json(clubs);
    });
});

// Get club events
app.get('/clubs/:id/events', (req, res) => {
    const { id } = req.params;
    
    db.all('SELECT * FROM Events WHERE ClubID = ?', [id], (err, events) => {
        if (err) {
            res.status(500).send({ message: 'Error fetching club events' });
            return;
        }
        res.json(events);
    });
});

// Get event registrations
app.get('/events/:id/registrations', authenticateToken, (req, res) => {
    const { id } = req.params;
    console.log('Fetching registrations for event:', id);
    
    db.all(`
        SELECT 
            er.RegistrationID,
            er.RegistrationDate,
            u.UserID as StudentID,
            u.Username as StudentName,
            u.Email as StudentEmail
        FROM EventRegistrations er
        JOIN Users u ON er.StudentID = u.UserID
        WHERE er.EventID = ?
    `, [id], (err, registrations) => {
        if (err) {
            console.error('Error fetching event registrations:', err);
            return res.status(500).json({ message: 'Error fetching registrations' });
        }
        console.log('Found registrations:', registrations);
        res.json(registrations);
    });
});

// Get all event registrations (admin only)
app.get('/event-registrations', authenticateToken, (req, res) => {
    // Check if user is admin
    if (req.user.Role !== 'admin') {
        return res.status(403).json({ message: 'Access denied. Admin only.' });
    }

    db.all(`
        SELECT 
            er.RegistrationID,
            er.RegistrationDate,
            e.EventName,
            c.ClubName,
            u.Username as StudentName,
            u.Email as StudentEmail
        FROM EventRegistrations er
        JOIN Events e ON er.EventID = e.EventID
        JOIN Clubs c ON e.ClubID = c.ClubID
        JOIN Users u ON er.StudentID = u.UserID
        ORDER BY er.RegistrationDate DESC
    `, [], (err, registrations) => {
        if (err) {
            console.error('Error fetching all registrations:', err);
            return res.status(500).json({ message: 'Error fetching registrations' });
        }
        res.json(registrations);
    });
});

// Get club by faculty ID
app.get('/clubs/faculty/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.get('SELECT * FROM Clubs WHERE FacultyAdvisor = ?', [id], (err, club) => {
        if (err) {
            console.error('Error fetching club:', err);
            return res.status(500).json({ message: 'Error fetching club' });
        }
        if (!club) {
            console.error('No club found for faculty:', id);
            return res.status(404).json({ message: 'No club found for this faculty' });
        }
        res.json(club);
    });
});

// Membership endpoints
app.post('/memberships', (req, res) => {
    const { StudentID, ClubID, Role, JoinDate } = req.body;
    if (!StudentID || !ClubID) {
        return res.status(400).json({ message: 'StudentID and ClubID are required' });
    }
    
    db.run('INSERT INTO Memberships (StudentID, ClubID, Role, JoinDate) VALUES (?, ?, ?, ?)',
        [StudentID, ClubID, Role, JoinDate],
        function(err) {
            if (err) {
                console.error('Error creating membership:', err);
                res.status(500).json({ message: 'Error creating membership' });
                return;
            }
            res.status(201).json({ message: 'Membership created successfully' });
        }
    );
});

app.put('/memberships/:studentId', (req, res) => {
    const { studentId } = req.params;
    const { Role } = req.body;
    
    if (!Role) {
        return res.status(400).json({ message: 'Role is required' });
    }
    
    db.run('UPDATE Memberships SET Role = ? WHERE StudentID = ?',
        [Role, studentId],
        function(err) {
            if (err) {
                console.error('Error updating membership:', err);
                res.status(500).json({ message: 'Error updating membership' });
                return;
            }
            if (this.changes === 0) {
                res.status(404).json({ message: 'Membership not found' });
                return;
            }
            res.json({ message: 'Membership updated successfully' });
        }
    );
});

app.delete('/memberships/:studentId', (req, res) => {
    const { studentId } = req.params;
    
    db.run('DELETE FROM Memberships WHERE StudentID = ?',
        [studentId],
        function(err) {
            if (err) {
                console.error('Error deleting membership:', err);
                res.status(500).json({ message: 'Error deleting membership' });
                return;
            }
            if (this.changes === 0) {
                res.status(404).json({ message: 'Membership not found' });
                return;
            }
            res.json({ message: 'Membership deleted successfully' });
        }
    );
});

// Event endpoints
app.post('/events', authenticateToken, async (req, res) => {
    try {
        const { EventName, eventDate, Venue } = req.body;
        const FacultyID = req.user.FacultyID;
        
        console.log('Creating event with data:', {
            FacultyID,
            EventName,
            eventDate,
            Venue
        });

        // First get the club for this faculty
        const club = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM Clubs WHERE FacultyAdvisor = ?', [FacultyID], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!club) {
            console.error('No club found for faculty:', FacultyID);
            return res.status(404).json({ 
                message: 'No club found for this faculty. Please create a club first.',
                facultyId: FacultyID
            });
        }

        const ClubID = club.ClubID;

        // Validate required fields
        if (!EventName || !eventDate) {
            return res.status(400).json({ 
                message: 'EventName and Date are required',
                received: {
                    EventName: EventName || 'missing',
                    eventDate: eventDate || 'missing',
                    Venue: Venue || 'missing'
                }
            });
        }

        // Format the date to SQLite compatible format
        const dateObj = new Date(eventDate);
        if (isNaN(dateObj.getTime())) {
            return res.status(400).json({ message: 'Invalid date format' });
        }
        const formattedDate = dateObj.toISOString().replace('T', ' ').slice(0, 19);

        // Create Events table if it doesn't exist
        await new Promise((resolve, reject) => {
            const createTableSQL = `
                CREATE TABLE IF NOT EXISTS Events (
                    EventID INTEGER PRIMARY KEY AUTOINCREMENT,
                    ClubID INTEGER NOT NULL,
                    EventName TEXT NOT NULL,
                    Date TEXT NOT NULL,
                    Venue TEXT,
                    FOREIGN KEY (ClubID) REFERENCES Clubs(ClubID)
                )
            `;
            db.run(createTableSQL, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        // Insert event
        const result = await new Promise((resolve, reject) => {
            const sql = `
                INSERT INTO Events (ClubID, EventName, Date, Venue) 
                VALUES (?, ?, ?, ?)
            `;
            const params = [ClubID, EventName, formattedDate, Venue || null];
            
            db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve(this.lastID);
            });
        });

        res.status(201).json({ 
            message: 'Event created successfully',
            eventId: result
        });

    } catch (error) {
        console.error('Error in event creation:', error);
        res.status(500).json({ 
            message: 'Error creating event',
            error: error.message
        });
    }
});

app.delete('/events/:id', (req, res) => {
    const { id } = req.params;
    
    db.run('DELETE FROM Events WHERE EventID = ?',
        [id],
        function(err) {
            if (err) {
                console.error('Error deleting event:', err);
                res.status(500).json({ message: 'Error deleting event' });
                return;
            }
            if (this.changes === 0) {
                res.status(404).json({ message: 'Event not found' });
                return;
            }
            res.json({ message: 'Event deleted successfully' });
        }
    );
});

// Add this endpoint after your other routes but before app.listen
app.get('/api/db-dump', authenticateToken, (req, res) => {
    // Check if user is admin
    if (req.user.Role !== 'admin') {
        return res.status(403).json({ message: 'Access denied. Admin only.' });
    }

    const tables = [
        'Users',
        'Students',
        'Faculty',
        'Clubs',
        'Memberships',
        'Events',
        'EventRegistrations',
        'Payments'
    ];

    const results = {};
    let completed = 0;

    tables.forEach(table => {
        db.all(`SELECT * FROM ${table}`, [], (err, rows) => {
            if (err) {
                console.error(`Error fetching ${table}:`, err);
                results[table] = { error: err.message };
            } else {
                results[table] = rows;
            }

            completed++;
            if (completed === tables.length) {
                res.json(results);
            }
        });
    });
});

// Initialize database tables
function initializeDatabase() {
    // Create Users table
    db.run(`
        CREATE TABLE IF NOT EXISTS Users (
            UserID INTEGER PRIMARY KEY AUTOINCREMENT,
            Username TEXT UNIQUE NOT NULL,
            Password TEXT NOT NULL,
            Role TEXT NOT NULL,
            Email TEXT UNIQUE NOT NULL
        )
    `);

    // Create Faculty table
    db.run(`
        CREATE TABLE IF NOT EXISTS Faculty (
            FacultyID INTEGER PRIMARY KEY,
            Name TEXT NOT NULL,
            Email TEXT UNIQUE NOT NULL,
            FOREIGN KEY (FacultyID) REFERENCES Users(UserID)
        )
    `);

    // Create Clubs table
    db.run(`
        CREATE TABLE IF NOT EXISTS Clubs (
            ClubID INTEGER PRIMARY KEY AUTOINCREMENT,
            ClubName TEXT NOT NULL,
            FacultyAdvisor INTEGER NOT NULL,
            Domain TEXT,
            FOREIGN KEY (FacultyAdvisor) REFERENCES Faculty(FacultyID)
        )
    `);

    // Create Events table
    db.run(`
        CREATE TABLE IF NOT EXISTS Events (
            EventID INTEGER PRIMARY KEY AUTOINCREMENT,
            ClubID INTEGER NOT NULL,
            EventName TEXT NOT NULL,
            Date TEXT NOT NULL,
            Venue TEXT,
            FOREIGN KEY (ClubID) REFERENCES Clubs(ClubID)
        )
    `);

    // Create EventRegistrations table
    db.run(`
        CREATE TABLE IF NOT EXISTS EventRegistrations (
            RegistrationID INTEGER PRIMARY KEY AUTOINCREMENT,
            EventID INTEGER NOT NULL,
            StudentID INTEGER NOT NULL,
            RegistrationDate TEXT NOT NULL,
            FOREIGN KEY (EventID) REFERENCES Events(EventID),
            FOREIGN KEY (StudentID) REFERENCES Users(UserID),
            UNIQUE(EventID, StudentID)
        )
    `);

    // Create Memberships table if it doesn't exist
    db.run(`
        CREATE TABLE IF NOT EXISTS Memberships (
            MembershipID INTEGER PRIMARY KEY AUTOINCREMENT,
            StudentID INTEGER NOT NULL,
            ClubID INTEGER NOT NULL,
            Role TEXT NOT NULL DEFAULT 'member',
            JoinDate TEXT NOT NULL,
            FOREIGN KEY (StudentID) REFERENCES Users(UserID),
            FOREIGN KEY (ClubID) REFERENCES Clubs(ClubID),
            UNIQUE(StudentID, ClubID)
        )
    `);

    console.log('Database tables initialized');
}

// Call initializeDatabase when server starts
initializeDatabase();

// Club endpoints
app.post('/clubs', authenticateToken, async (req, res) => {
    try {
        const { ClubName, Domain } = req.body;
        const FacultyID = req.user.FacultyID;
        const userRole = req.user.Role;

        console.log('Creating club with data:', {
            FacultyID,
            ClubName,
            Domain,
            userRole
        });

        // Validate required fields
        if (!ClubName) {
            return res.status(400).json({ 
                message: 'ClubName is required',
                received: {
                    ClubName: ClubName || 'missing',
                    Domain: Domain || 'missing'
                }
            });
        }

        // For admin users, allow them to create clubs without faculty check
        if (userRole === 'admin') {
            // Create club directly
            const insertSQL = `
                INSERT INTO Clubs (ClubName, FacultyAdvisor, Domain) 
                VALUES (?, ?, ?)
            `;
            const params = [ClubName, FacultyID, Domain || null];

            const result = await new Promise((resolve, reject) => {
                db.run(insertSQL, params, function(err) {
                    if (err) {
                        console.error('Error inserting club:', err);
                        reject(err);
                    } else {
                        console.log('Club inserted successfully, ID:', this.lastID);
                        resolve(this.lastID);
                    }
                });
            });

            return res.status(201).json({ 
                message: 'Club created successfully',
                clubId: result
            });
        }

        // For non-admin users, check faculty status
        const faculty = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM Faculty WHERE FacultyID = ?', [FacultyID], (err, row) => {
                if (err) {
                    console.error('Error checking faculty:', err);
                    reject(err);
                } else {
                    console.log('Faculty check result:', row ? 'Found' : 'Not found');
                    resolve(row);
                }
            });
        });

        if (!faculty) {
            console.error('Faculty not found:', FacultyID);
            return res.status(404).json({ 
                message: 'Faculty not found. Please register as a faculty member first.',
                facultyId: FacultyID
            });
        }

        // Check if club already exists for this faculty
        const existingClub = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM Clubs WHERE FacultyAdvisor = ?', [FacultyID], (err, row) => {
                if (err) {
                    console.error('Error checking existing club:', err);
                    reject(err);
                } else {
                    console.log('Existing club check:', row ? 'Found' : 'Not found');
                    resolve(row);
                }
            });
        });

        if (existingClub) {
            return res.status(400).json({ 
                message: 'You already have a club',
                club: existingClub
            });
        }

        // Insert club
        const insertSQL = `
            INSERT INTO Clubs (ClubName, FacultyAdvisor, Domain) 
            VALUES (?, ?, ?)
        `;
        const params = [ClubName, FacultyID, Domain || null];

        const result = await new Promise((resolve, reject) => {
            db.run(insertSQL, params, function(err) {
                if (err) {
                    console.error('Error inserting club:', err);
                    reject(err);
                } else {
                    console.log('Club inserted successfully, ID:', this.lastID);
                    resolve(this.lastID);
                }
            });
        });

        res.status(201).json({ 
            message: 'Club created successfully',
            clubId: result
        });

    } catch (error) {
        console.error('Error in club creation:', error);
        res.status(500).json({ 
            message: 'Error creating club',
            error: error.message,
            stack: error.stack
        });
    }
});

// Get all users (admin only)
app.get('/users', authenticateToken, (req, res) => {
    // Check if user is admin
    if (req.user.Role !== 'admin') {
        return res.status(403).json({ message: 'Access denied. Admin only.' });
    }

    db.all(`
        SELECT 
            u.UserID,
            u.Username,
            u.Email,
            u.Role,
            CASE 
                WHEN u.Role = 'admin' THEN f.Name
                WHEN u.Role = 'student' THEN s.Name
                ELSE NULL
            END as Name,
            CASE 
                WHEN u.Role = 'student' THEN s.Department
                ELSE NULL
            END as Department,
            CASE 
                WHEN u.Role = 'admin' THEN f.FacultyID
                ELSE NULL
            END as FacultyID,
            CASE 
                WHEN u.Role = 'student' THEN s.StudentID
                ELSE NULL
            END as StudentID
        FROM Users u
        LEFT JOIN Faculty f ON u.UserID = f.FacultyID
        LEFT JOIN Students s ON u.UserID = s.StudentID
        ORDER BY u.Role, u.Username
    `, [], (err, users) => {
        if (err) {
            console.error('Error fetching users:', err);
            return res.status(500).json({ message: 'Error fetching users' });
        }
        res.json(users);
    });
});

// Get all clubs
app.get('/clubs', authenticateToken, (req, res) => {
    console.log('Fetching all clubs...');
    db.all('SELECT * FROM Clubs', [], (err, clubs) => {
        if (err) {
            console.error('Error fetching clubs:', err);
            res.status(500).json({ message: 'Error fetching clubs' });
            return;
        }
        console.log('Clubs found:', clubs);
        res.json(clubs);
    });
});

// Get all events
app.get('/events', authenticateToken, (req, res) => {
    console.log('Fetching all events...');
    db.all(`
        SELECT e.*, c.ClubName 
        FROM Events e
        JOIN Clubs c ON e.ClubID = c.ClubID
    `, [], (err, events) => {
        if (err) {
            console.error('Error fetching events:', err);
            res.status(500).json({ message: 'Error fetching events' });
            return;
        }
        console.log('Events found:', events);
        res.json(events);
    });
});

// Get student's club events
app.get('/students/:id/club-events', authenticateToken, (req, res) => {
    const { id } = req.params;
    console.log(`Fetching club events for student ${id}...`);
    
    db.all(`
        SELECT e.*, c.ClubName 
        FROM Events e
        JOIN Clubs c ON e.ClubID = c.ClubID
        JOIN Memberships m ON c.ClubID = m.ClubID
        WHERE m.StudentID = ?
    `, [id], (err, events) => {
        if (err) {
            console.error('Error fetching student club events:', err);
            res.status(500).json({ message: 'Error fetching student club events' });
            return;
        }
        console.log('Student club events found:', events);
        res.json(events);
    });
});

// Event registration endpoint
app.post('/event-registrations', authenticateToken, (req, res) => {
    console.log('Event registration request received:', req.body);
    
    const { EventID, StudentID } = req.body;
    
    // Validate input
    if (!EventID || !StudentID) {
        console.error('Missing required fields:', { EventID, StudentID });
        return res.status(400).json({ 
            message: 'EventID and StudentID are required',
            received: { EventID, StudentID }
        });
    }

    // Check if event exists
    db.get('SELECT * FROM Events WHERE EventID = ?', [EventID], (err, event) => {
        if (err) {
            console.error('Error checking event:', err);
            return res.status(500).json({ message: 'Error checking event' });
        }

        if (!event) {
            console.error('Event not found:', EventID);
            return res.status(404).json({ message: 'Event not found' });
        }

        // Check if student exists
        db.get('SELECT * FROM Users WHERE UserID = ? AND Role = "student"', [StudentID], (err, student) => {
            if (err) {
                console.error('Error checking student:', err);
                return res.status(500).json({ message: 'Error checking student' });
            }

            if (!student) {
                console.error('Student not found:', StudentID);
                return res.status(404).json({ message: 'Student not found' });
            }

            // Check if student is already registered
            db.get(`
                SELECT * FROM EventRegistrations 
                WHERE EventID = ? AND StudentID = ?
            `, [EventID, StudentID], (err, existing) => {
                if (err) {
                    console.error('Error checking existing registration:', err);
                    return res.status(500).json({ message: 'Error checking registration' });
                }

                if (existing) {
                    console.log('Student already registered:', { EventID, StudentID });
                    return res.status(400).json({ message: 'You are already registered for this event' });
                }

                // Create registration
                db.run(`
                    INSERT INTO EventRegistrations (EventID, StudentID, RegistrationDate)
                    VALUES (?, ?, datetime('now'))
                `, [EventID, StudentID], function(err) {
                    if (err) {
                        console.error('Error creating registration:', err);
                        return res.status(500).json({ message: 'Error registering for event' });
                    }
                    console.log('Registration created successfully:', this.lastID);
                    res.status(201).json({ 
                        message: 'Successfully registered for the event',
                        registrationId: this.lastID
                    });
                });
            });
        });
    });
});

// Get event registrations for a student
app.get('/students/:id/event-registrations', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.all(`
        SELECT e.*, c.ClubName 
        FROM Events e
        JOIN EventRegistrations er ON e.EventID = er.EventID
        JOIN Clubs c ON e.ClubID = c.ClubID
        WHERE er.StudentID = ?
    `, [id], (err, registrations) => {
        if (err) {
            console.error('Error fetching event registrations:', err);
            return res.status(500).json({ message: 'Error fetching registrations' });
        }
        res.json(registrations);
    });
});

// Get pending applications for a club
app.get('/clubs/:id/pending-applications', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.all(`
        SELECT 
            a.ApplicationID,
            a.ApplicationDate,
            u.UserID as StudentID,
            u.Username as StudentName,
            u.Email as StudentEmail
        FROM ClubApplications a
        JOIN Users u ON a.StudentID = u.UserID
        WHERE a.ClubID = ? AND a.Status = 'pending'
    `, [id], (err, applications) => {
        if (err) {
            console.error('Error fetching pending applications:', err);
            return res.status(500).json({ message: 'Error fetching applications' });
        }
        res.json(applications);
    });
});

// Approve application
app.post('/applications/:id/approve', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.run('BEGIN TRANSACTION', (err) => {
        if (err) {
            return res.status(500).json({ message: 'Error starting transaction' });
        }

        // Get application details
        db.get(`
            SELECT * FROM ClubApplications 
            WHERE ApplicationID = ? AND Status = 'pending'
        `, [id], (err, application) => {
            if (err) {
                db.run('ROLLBACK');
                return res.status(500).json({ message: 'Error fetching application' });
            }

            if (!application) {
                db.run('ROLLBACK');
                return res.status(404).json({ message: 'Application not found' });
            }

            // Update application status
            db.run(`
                UPDATE ClubApplications 
                SET Status = 'approved', 
                    ProcessedDate = datetime('now')
                WHERE ApplicationID = ?
            `, [id], (err) => {
                if (err) {
                    db.run('ROLLBACK');
                    return res.status(500).json({ message: 'Error updating application' });
                }

                // Add student to club members
                db.run(`
                    INSERT INTO Memberships (StudentID, ClubID, Role, JoinDate)
                    VALUES (?, ?, 'member', datetime('now'))
                `, [application.StudentID, application.ClubID], (err) => {
                    if (err) {
                        db.run('ROLLBACK');
                        return res.status(500).json({ message: 'Error adding member' });
                    }

                    db.run('COMMIT', (err) => {
                        if (err) {
                            db.run('ROLLBACK');
                            return res.status(500).json({ message: 'Error committing transaction' });
                        }
                        res.json({ message: 'Application approved successfully' });
                    });
                });
            });
        });
    });
});

// Reject application
app.post('/applications/:id/reject', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.run(`
        UPDATE ClubApplications 
        SET Status = 'rejected', 
            ProcessedDate = datetime('now')
        WHERE ApplicationID = ?
    `, [id], function(err) {
        if (err) {
            console.error('Error rejecting application:', err);
            return res.status(500).json({ message: 'Error rejecting application' });
        }
        if (this.changes === 0) {
            return res.status(404).json({ message: 'Application not found' });
        }
        res.json({ message: 'Application rejected successfully' });
    });
});

// Create ClubApplications table if it doesn't exist
db.run(`
    CREATE TABLE IF NOT EXISTS ClubApplications (
        ApplicationID INTEGER PRIMARY KEY AUTOINCREMENT,
        ClubID INTEGER NOT NULL,
        StudentID INTEGER NOT NULL,
        ApplicationDate TEXT NOT NULL,
        Status TEXT NOT NULL DEFAULT 'pending',
        ProcessedDate TEXT,
        FOREIGN KEY (ClubID) REFERENCES Clubs(ClubID),
        FOREIGN KEY (StudentID) REFERENCES Users(UserID),
        UNIQUE(ClubID, StudentID)
    )
`);

// Submit club application
app.post('/club-applications', authenticateToken, (req, res) => {
    const { ClubID, StudentID } = req.body;
    
    // Validate input
    if (!ClubID || !StudentID) {
        return res.status(400).json({ message: 'ClubID and StudentID are required' });
    }

    // Check if student exists
    db.get('SELECT * FROM Users WHERE UserID = ? AND Role = "student"', [StudentID], (err, student) => {
        if (err) {
            console.error('Error checking student:', err);
            return res.status(500).json({ message: 'Error checking student' });
        }

        if (!student) {
            return res.status(404).json({ message: 'Student not found' });
        }

        // Check if club exists
        db.get('SELECT * FROM Clubs WHERE ClubID = ?', [ClubID], (err, club) => {
            if (err) {
                console.error('Error checking club:', err);
                return res.status(500).json({ message: 'Error checking club' });
            }

            if (!club) {
                return res.status(404).json({ message: 'Club not found' });
            }

            // Check if student is already a member
            db.get('SELECT * FROM Memberships WHERE StudentID = ? AND ClubID = ?', [StudentID, ClubID], (err, membership) => {
                if (err) {
                    console.error('Error checking membership:', err);
                    return res.status(500).json({ message: 'Error checking membership' });
                }

                if (membership) {
                    return res.status(400).json({ message: 'You are already a member of this club' });
                }

                // Check if student has already applied
                db.get('SELECT * FROM ClubApplications WHERE StudentID = ? AND ClubID = ?', [StudentID, ClubID], (err, application) => {
                    if (err) {
                        console.error('Error checking application:', err);
                        return res.status(500).json({ message: 'Error checking application' });
                    }

                    if (application) {
                        return res.status(400).json({ message: 'You have already applied to this club' });
                    }

                    // Create application
                    db.run(`
                        INSERT INTO ClubApplications (ClubID, StudentID, ApplicationDate)
                        VALUES (?, ?, datetime('now'))
                    `, [ClubID, StudentID], function(err) {
                        if (err) {
                            console.error('Error creating application:', err);
                            return res.status(500).json({ message: 'Error creating application' });
                        }
                        res.status(201).json({ 
                            message: 'Application submitted successfully',
                            applicationId: this.lastID
                        });
                    });
                });
            });
        });
    });
});

// Get student's applications
app.get('/students/:id/applications', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.all(`
        SELECT 
            a.ApplicationID,
            a.ApplicationDate,
            a.Status,
            a.ProcessedDate,
            c.ClubName
        FROM ClubApplications a
        JOIN Clubs c ON a.ClubID = c.ClubID
        WHERE a.StudentID = ?
        ORDER BY a.ApplicationDate DESC
    `, [id], (err, applications) => {
        if (err) {
            console.error('Error fetching applications:', err);
            return res.status(500).json({ message: 'Error fetching applications' });
        }
        res.json(applications);
    });
});

// Get club details
app.get('/clubs/:clubId', authenticateToken, (req, res) => {
  const { clubId } = req.params;
  
  db.get(`
    SELECT c.*, f.Name as FacultyName, f.Email as FacultyEmail
    FROM Clubs c
    JOIN Faculty f ON c.FacultyAdvisor = f.FacultyID
    WHERE c.ClubID = ?
  `, [clubId], (err, club) => {
    if (err) {
      console.error('Error fetching club details:', err);
      return res.status(500).json({ message: 'Error fetching club details' });
    }
    
    if (!club) {
      return res.status(404).json({ message: 'Club not found' });
    }
    
    res.json(club);
  });
});

// Start the server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});