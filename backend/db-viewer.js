const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

// Function to view all tables
function viewAllTables() {
    db.all("SELECT name FROM sqlite_master WHERE type='table'", [], (err, tables) => {
        if (err) {
            console.error('Error getting tables:', err);
            return;
        }
        console.log('\nAvailable tables:');
        tables.forEach(table => {
            console.log(`- ${table.name}`);
        });
        console.log('\n');
    });
}

// Function to view all clubs
function viewAllClubs() {
    db.all("SELECT * FROM Clubs", [], (err, clubs) => {
        if (err) {
            console.error('Error getting clubs:', err);
            return;
        }
        console.log('\nAll Clubs:');
        clubs.forEach(club => {
            console.log(`ID: ${club.ClubID}`);
            console.log(`Name: ${club.ClubName}`);
            console.log(`Domain: ${club.Domain}`);
            console.log(`Faculty Advisor: ${club.FacultyAdvisor}`);
            console.log('-------------------');
        });
    });
}

// Function to view all events
function viewAllEvents() {
    db.all("SELECT * FROM Events", [], (err, events) => {
        if (err) {
            console.error('Error getting events:', err);
            return;
        }
        console.log('\nAll Events:');
        events.forEach(event => {
            console.log(`ID: ${event.EventID}`);
            console.log(`Name: ${event.EventName}`);
            console.log(`Club ID: ${event.ClubID}`);
            console.log(`Date: ${event.Date}`);
            console.log(`Venue: ${event.Venue}`);
            console.log('-------------------');
        });
    });
}

// Main function
function main() {
    console.log('Database Viewer');
    console.log('===============');
    
    viewAllTables();
    viewAllClubs();
    viewAllEvents();
    
    // Close the database connection after a short delay
    setTimeout(() => {
        db.close();
    }, 1000);
}

main(); 