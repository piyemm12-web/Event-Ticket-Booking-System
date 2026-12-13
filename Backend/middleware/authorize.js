const authorizeRole = (...allowedRoles) => {
    return (req, res, next) => {
        //check authentication
        if (!req.user) {
            return res.status(401).json({
                error: 'Autherization Required'
            });
        }
        //check user role
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                error: 'Access forbidden: insufficient permissions'
            });
        }
        next();
    };
};

module.exports = authorizeRole;