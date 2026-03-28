// ============================================
// services/authService.js
// User authentication and JWT token management
// ============================================
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const JWT_SECRET = process.env.JWT_SECRET || 'enterprise-agents-secret-key-2026';
const TOKEN_EXPIRY = '7d'; // Token expires in 7 days

/**
 * Register a new user
 * @param {string} name - User full name
 * @param {string} email - User email address
 * @param {string} password - User password (in production, should be hashed)
 * @param {string} role - User role (admin/manager/employee)
 * @param {string} department - User department
 */
async function register({ name, email, password, role = 'employee', department = 'General' }) {
  try {
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return { success: false, error: 'Email already registered' };
    }

    // In production, password should be hashed using bcrypt
    // For now, storing as-is (NOT SECURE - demo only)
    const user = await User.create({
      name,
      email,
      password, // Store password (demo only - use bcrypt in production)
      role,
      department,
      isOnboarded: true // Mark as set up
    });

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRY }
    );

    return {
      success: true,
      message: 'User registered successfully',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      },
      token
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Login user with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 */
async function login({ email, password }) {
  try {
    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return { success: false, error: 'Invalid email or password', statusCode: 401 };
    }

    // Simple password check (production should use bcrypt)
    if (user.password !== password) {
      return { success: false, error: 'Invalid email or password', statusCode: 401 };
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRY }
    );

    return {
      success: true,
      message: 'Login successful',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      },
      token
    };
  } catch (err) {
    return { success: false, error: err.message, statusCode: 500 };
  }
}

/**
 * Verify JWT token and extract user info
 * @param {string} token - JWT token from Authorization header
 */
function verifyToken(token) {
  try {
    // Remove 'Bearer ' prefix if present
    const cleanToken = token.startsWith('Bearer ') ? token.slice(7) : token;
    const decoded = jwt.verify(cleanToken, JWT_SECRET);
    return { success: true, user: decoded };
  } catch (err) {
    return { success: false, error: 'Invalid or expired token' };
  }
}

/**
 * Middleware to verify JWT token from Authorization header
 */
function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Authorization header missing' });
    }

    const result = verifyToken(authHeader);
    if (!result.success) {
      return res.status(401).json({ error: result.error });
    }

    // Attach user to request
    req.user = result.user;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Authentication failed' });
  }
}

/**
 * Check if user has required role
 * @param {string|array} requiredRole - Role(s) required to access
 */
function requireRole(requiredRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
}

module.exports = {
  register,
  login,
  verifyToken,
  authMiddleware,
  requireRole,
  JWT_SECRET
};
