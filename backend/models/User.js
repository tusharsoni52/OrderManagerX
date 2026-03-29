const database = require('../config/database');

class User {
    static async create(username, name, email, hashedPassword) {
        const sql = 'INSERT INTO users (username, name, email, password) VALUES (?, ?, ?, ?)';
        try {
            const result = await database.run(sql, [username, name, email, hashedPassword]);
            return result.id;
        } catch (error) {
            throw error;
        }
    }

    static async findByUsername(username) {
        const sql = 'SELECT * FROM users WHERE username = ?';
        try {
            const user = await database.get(sql, [username]);
            return user;
        } catch (error) {
            throw error;
        }
    }

    static async findByEmail(email) {
        const sql = 'SELECT * FROM users WHERE email = ?';
        try {
            const user = await database.get(sql, [email]);
            return user;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        const sql = 'SELECT id, username, name, email, created_at FROM users WHERE id = ?';
        try {
            const user = await database.get(sql, [id]);
            return user;
        } catch (error) {
            throw error;
        }
    }
}

module.exports = User;
