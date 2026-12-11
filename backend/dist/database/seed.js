"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSeeds = runSeeds;
const promise_1 = __importDefault(require("mysql2/promise"));
const crypto_1 = require("crypto");
const env_1 = require("../config/env");
async function runSeeds() {
    console.log('🌱 Seeding database:', env_1.config.db.database);
    const connection = await promise_1.default.createConnection({
        host: env_1.config.db.host,
        port: env_1.config.db.port,
        user: env_1.config.db.user,
        password: env_1.config.db.password,
        database: env_1.config.db.database,
        multipleStatements: true,
    });
    try {
        // Clean old data in correct order
        await connection.query('SET FOREIGN_KEY_CHECKS = 0;');
        await connection.query('TRUNCATE TABLE audit_logs;');
        await connection.query('TRUNCATE TABLE notifications;');
        await connection.query('TRUNCATE TABLE posts;');
        await connection.query('TRUNCATE TABLE recommendations;');
        await connection.query('TRUNCATE TABLE notes;');
        await connection.query('TRUNCATE TABLE tasks;');
        await connection.query('TRUNCATE TABLE meetings;');
        await connection.query('TRUNCATE TABLE interactions;');
        await connection.query('TRUNCATE TABLE goal_progress;');
        await connection.query('TRUNCATE TABLE goals;');
        await connection.query('TRUNCATE TABLE contact_tags;');
        await connection.query('TRUNCATE TABLE tags;');
        await connection.query('TRUNCATE TABLE contacts;');
        await connection.query('TRUNCATE TABLE user_personas;');
        await connection.query('TRUNCATE TABLE user_profiles;');
        await connection.query('TRUNCATE TABLE oauth_accounts;');
        await connection.query('TRUNCATE TABLE users;');
        await connection.query('SET FOREIGN_KEY_CHECKS = 1;');
        const usersToSeed = [
            {
                name: 'Sanjeev Sarma',
                email: env_1.config.adminEmail,
                avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
                headline: 'Strategic Director & Tech Advisor',
                bio: 'Building high-growth teams and strategic partnerships.',
                company: 'SansNetwork Enterprise',
                role: 'Director of Strategy',
                location: 'Mumbai, India',
                industry: 'Technology / SaaS',
                persona: 'Strategic Leader',
            },
            ...(process.env.NODE_ENV === 'production' ? [] : [{
                    name: 'Geeta Rathod',
                    email: 'geeta.rathod@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
                    headline: 'VP of People & Culture',
                    bio: 'Passionate about talent, leadership, and high-trust organizations.',
                    company: 'SansNetwork Enterprise',
                    role: 'VP of People',
                    location: 'Bengaluru, India',
                    industry: 'Human Resources / Talent',
                    persona: 'People & Talent Leader',
                },
                {
                    name: 'Vinay Mishra',
                    email: 'vinay.mishra@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
                    headline: 'Lead Solutions Architect',
                    bio: 'Designing scalable cloud architecture and enterprise systems.',
                    company: 'SansNetwork Enterprise',
                    role: 'Lead Solutions Architect',
                    location: 'Delhi, India',
                    industry: 'Cloud Architecture',
                    persona: 'Technical Architect',
                }]),
            ...(process.env.NODE_ENV === 'production' ? [] : [{
                    name: 'Abhinav N',
                    email: 'abhinav.n@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
                    headline: 'Senior Product Manager',
                    bio: 'Crafting user-centric products and leading agile delivery.',
                    company: 'SansNetwork Enterprise',
                    role: 'Senior Product Manager',
                    location: 'Hyderabad, India',
                    industry: 'Product Management',
                    persona: 'Product Innovator',
                },
                {
                    name: 'Devyani',
                    email: 'devyani@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
                    headline: 'Head of Design & UX',
                    bio: 'Creating intuitive, accessible, and delight-driven product experiences.',
                    company: 'SansNetwork Enterprise',
                    role: 'Head of Design',
                    location: 'Pune, India',
                    industry: 'Product Design / UX',
                    persona: 'Design Visionary',
                },
                {
                    name: 'Abhishek Tiwari',
                    email: 'abhishek.tiwari@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80',
                    headline: 'Senior Engineering Manager',
                    bio: 'Leading engineering teams building mission-critical platforms.',
                    company: 'SansNetwork Enterprise',
                    role: 'Senior Engineering Manager',
                    location: 'Bengaluru, India',
                    industry: 'Software Engineering',
                    persona: 'Engineering Leader',
                },
                {
                    name: 'Hitesh Mishra',
                    email: 'hitesh.mishra@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&auto=format&fit=crop&q=80',
                    headline: 'Head of Business Development',
                    bio: 'Driving strategic revenue growth and channel partnerships.',
                    company: 'SansNetwork Enterprise',
                    role: 'Head of Business Development',
                    location: 'Gurugram, India',
                    industry: 'Business Development',
                    persona: 'Dealmaker & Strategist',
                },
                {
                    name: 'Mayur Tiwari',
                    email: 'mayur.tiwari@sansnetwork.com',
                    avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
                    headline: 'Operations & Growth Lead',
                    bio: 'Optimizing cross-functional operations and execution speed.',
                    company: 'SansNetwork Enterprise',
                    role: 'Operations & Growth Lead',
                    location: 'Noida, India',
                    industry: 'Operations & Growth',
                    persona: 'Operations Architect',
                }]),
        ];
        for (const u of usersToSeed) {
            const inviteToken = (0, crypto_1.randomBytes)(32).toString('hex');
            const inviteHash = (0, crypto_1.createHash)('sha256').update(inviteToken).digest('hex');
            const [res] = await connection.execute(`INSERT INTO users (email, password_hash, display_name, avatar_url, status, invited_by_admin, invite_token_hash, invite_expires_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 3650 DAY))`, [u.email, u.name, u.avatar, 'active', u.email === env_1.config.adminEmail ? 0 : 1, inviteHash]);
            const uid = res.insertId;
            await connection.execute(`INSERT INTO user_profiles (
          user_id, headline, bio, company, job_title, location, industry, timezone, skills, interests, networking_goals
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                uid,
                u.headline,
                u.bio,
                u.company,
                u.role,
                u.location,
                u.industry,
                'Asia/Kolkata',
                JSON.stringify(['Leadership', 'Strategic Planning', 'Collaboration']),
                JSON.stringify(['Enterprise SaaS', 'Innovation']),
                JSON.stringify(['Build strategic network']),
            ]);
            await connection.execute(`INSERT INTO user_personas (
          user_id, persona_name, communication_style, preferred_people, networking_goal, interests, confidence, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
                uid,
                u.persona,
                'Professional, Strategic & Direct',
                'Industry Leaders, Founders, Partners',
                'Build long-term high-value relationships',
                'Enterprise Innovation & Scaling',
                90,
                1,
            ]);
        }
        console.log('✅ Seed completed successfully with 8 users!');
    }
    catch (error) {
        console.error('❌ Error seeding database:', error);
        throw error;
    }
    finally {
        await connection.end();
    }
}
if (require.main === module) {
    runSeeds()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}
