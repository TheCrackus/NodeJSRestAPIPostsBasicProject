const { validationResult } = require('express-validator');
const Post = require('../models/post');
const fs = require('fs');
const path = require('path');
const User = require('../models/user');

exports.getPosts = (req, res, next) => {
    const currentPage = req.query.page || 1;
    const perPage = 2;
    let totalItems;

    Post.find().countDocuments()
        .then(count => {
            totalItems = count;

            return Post.find()
                .populate('creator', 'name')
                .skip((currentPage - 1) * perPage)
                .limit(perPage);
        })
        .then(posts => {
            res.status(200).json({
                message: 'Fecthed posts successfully!',
                posts: posts,
                totalItems: totalItems
            });
        })
        .catch(error => {
            if (!error.statusCode) {
                error.statusCode = 500;
            }

            next(error);
        });
};

exports.createPost = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const error = new Error('Validation failed!');
        error.statusCode = 422;
        throw error;
    }

    if (!req.file) {
        const error = new Error('No image provided!');
        error.statusCode = 422;
        throw error;
    }

    const imageUrl = req.file.path;
    const title = req.body.title;
    const content = req.body.content;

    const post = new Post({
        title: title,
        content: content,
        imageUrl: imageUrl,
        creator: req.userId
    });

    let savedPost;

    post.save()
        .then(result => {
            savedPost = result;

            return User.findById(req.userId);
        })
        .then(user => {
            if (!user) {
                const error = new Error('User could not be found!');
                error.statusCode = 404;
                throw error;
            }

            user.posts.push(post);

            return user.save();
        })
        .then(result => {
            return savedPost.populate('creator', 'name');
        })
        .then(populatedPost => {
            res.status(201).json({
                message: 'Post was created successfully!',
                post: populatedPost
            });
        })
        .catch(error => {
            if (!error.statusCode) {
                error.statusCode = 500;
            }

            next(error);
        });
};

exports.getPost = (req, res, next) => {
    const postId = req.params.postId;

    Post.findById(postId)
        .populate('creator', 'name')
        .then(post => {
            if (!post) {
                const error = Error('Could not found the post!');
                error.statusCode = 404;
                throw error;
            }

            res.status(200).json({
                message: 'Post fetched!',
                post: post
            });
        })
        .catch(error => {
            if (!error.statusCode) {
                error.statusCode = 500;
            }

            next(error);
        });
};

exports.editPost = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const error = new Error('Validation failed!');
        error.statusCode = 422;
        throw error;
    }

    const postId = req.params.postId;

    const title = req.body.title;
    const content = req.body.content;
    let image = req.body.imageUrl;

    if (req.file) {
        image = req.file.path;
    }

    if (!image) {
        const error = new Error('No file picked!');
        error.statusCode = 422;
        throw error;
    }

    Post.findById(postId)
        .then(post => {
            if (!post) {
                const error = Error('Could not found the post!');
                error.statusCode = 404;
                throw error;
            }

            if (post.creator.toString() !== req.userId) {
                const error = new Error('Not authorized!')
                error.statusCode = 403;
                throw error;
            }

            if (image !== post.imageUrl) {
                clearImage(post.imageUrl);
            }

            post.title = title;
            post.imageUrl = image;
            post.content = content;

            return post.save();
        })
        .then(result => {
            return result.populate('creator', 'name');
        })
        .then(populatedPost => {
            res.status(200).json({
                message: 'Post updated!',
                post: populatedPost
            });
        })
        .catch(error => {
            if (!error.statusCode) {
                error.statusCode = 500;
            }

            next(error);
        });
};

exports.deletePost = (req, res, next) => {
    const postId = req.params.postId;

    Post.findById(postId)
        .then(post => {
            if (!post) {
                const error = Error('Could not found the post!');
                error.statusCode = 404;
                throw error;
            }

            if (post.creator.toString() !== req.userId) {
                const error = new Error('Not authorized!')
                error.statusCode = 403;
                throw error;
            }

            clearImage(post.imageUrl);

            return Post.findByIdAndDelete(postId);
        })
        .then(result => {
            return User.findById(req.userId);
        })
        .then(user => {
            if (!user) {
                const error = new Error('User could not be found!');
                error.statusCode = 404;
                throw error;
            }

            user.posts.pull(postId);

            return user.save();
        })
        .then(result => {
            res.status(200).json({
                message: 'Post was deleted successfully'
            });
        })
        .catch(error => {
            if (!error.statusCode) {
                error.statusCode = 500;
            }

            next(error);
        })
};

const clearImage = filePath => {
    filePath = path.join(__dirname, '..', filePath);
    fs.unlink(filePath, error => console.log(error));
};
