const database = require('../config/database');
const bcrypt = require('bcryptjs');

async function seedDatabase() {
    try {
        await database.connect();
        console.log('Seeding database...');

        const existingAdmin = await database.get('SELECT id FROM users WHERE username = ?', ['admin']);
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash('admin', 10);
            await database.run(
                'INSERT INTO users (username, name, email, password) VALUES (?, ?, ?, ?)',
                ['admin', 'Administrator', 'admin@ordermanagerx.com', hashedPassword]
            );
            console.log('Admin user created  ->  username: admin  |  password: admin');
        } else {
            console.log('Admin user already exists. Skipping.');
        }

        await database.close();
    } catch (error) {
        console.error('Seeding error:', error);
        await database.close();
        process.exit(1);
    }
}

seedDatabase();