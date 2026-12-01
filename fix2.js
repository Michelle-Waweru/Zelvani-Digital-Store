const mysql = require('mysql2');

console.log("Connecting directly to MySQL...");

const connection = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'michelle@8230', // <--- PUT YOUR REAL PASSWORD HERE
  database: 'zelvani_digital_store',
  connectTimeout: 5000
});

connection.connect((err) => {
  if (err) {
    console.error("FAILED TO CONNECT. Error:", err.message);
    process.exit(1);
  }
  
  console.log("CONNECTED! Updating database...");
  
  // THIS IS THE ONLY THING CHANGED: Adding the address column
  connection.query("ALTER TABLE orders ADD COLUMN address VARCHAR(255) DEFAULT NULL;", (err, result) => {
    if (err) {
      if (err.code === 'ER_DUP_FIELDNAME') {
        console.log("SUCCESS: The 'address' column already exists! You are good to go.");
      } else {
        console.error("QUERY FAILED:", err.message);
      }
    } else {
      console.log("SUCCESS: Added 'address' column!");
    }
    process.exit(0);
  });
});