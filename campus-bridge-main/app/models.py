from __future__ import annotations

from datetime import UTC, datetime, timedelta

from flask import url_for
from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


DEFAULT_COURSE_IMAGES = {
    "Web 后端开发": (
        "assets/photos/courses/textbooks/web-backend-programming.jpg",
        "https://commons.wikimedia.org/wiki/File:1983_Programming_manual_occam_by_INMOS_Limited.jpg",
    ),
    "数据库系统": (
        "assets/photos/courses/textbooks/database-system-data-model.jpg",
        "https://commons.wikimedia.org/wiki/File:Salesforce_Product_and_Price_Book_Data_Model.jpg",
    ),
    "高等数学 A": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Elements_of_the_Differential_and_Integral_Calculus_-_Granville_-_Revised.djvu/page1-960px-Elements_of_the_Differential_and_Integral_Calculus_-_Granville_-_Revised.djvu.jpg",
        "https://commons.wikimedia.org/wiki/File:Elements_of_the_Differential_and_Integral_Calculus_-_Granville_-_Revised.djvu",
    ),
    "大学英语读写": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/English_textbook.jpg/960px-English_textbook.jpg",
        "https://commons.wikimedia.org/wiki/File:English_textbook.jpg",
    ),
    "数据结构": (
        "https://upload.wikimedia.org/wikipedia/commons/6/62/ArtOfComputerProgramming.jpg",
        "https://commons.wikimedia.org/wiki/File:ArtOfComputerProgramming.jpg",
    ),
    "中国近现代史纲要": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Four_textbooks_of_party_history_learning_and_education.jpg/960px-Four_textbooks_of_party_history_learning_and_education.jpg",
        "https://commons.wikimedia.org/wiki/File:Four_textbooks_of_party_history_learning_and_education.jpg",
    ),
    "概率论与数理统计": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/High_School_Probability_and_Statistics_Cover.jpg/960px-High_School_Probability_and_Statistics_Cover.jpg",
        "https://commons.wikimedia.org/wiki/File:High_School_Probability_and_Statistics_Cover.jpg",
    ),
    "软件工程": (
        "https://upload.wikimedia.org/wikipedia/commons/c/c7/Effective_software_testing.jpg",
        "https://commons.wikimedia.org/wiki/File:Effective_software_testing.jpg",
    ),
    "体育 羽毛球": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/A_little_birdie_told_me%2C_let%27s_play_Badminton_-_Flickr_-_katerha.jpg/960px-A_little_birdie_told_me%2C_let%27s_play_Badminton_-_Flickr_-_katerha.jpg",
        "https://commons.wikimedia.org/wiki/File:A_little_birdie_told_me,_let%27s_play_Badminton_-_Flickr_-_katerha.jpg",
    ),
    "创新创业基础": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/How_to_start_great_startup.jpg/960px-How_to_start_great_startup.jpg",
        "https://commons.wikimedia.org/wiki/File:How_to_start_great_startup.jpg",
    ),
    "计算机网络": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Cat_7_Network_Cable_Markings.jpg/960px-Cat_7_Network_Cable_Markings.jpg",
        "https://commons.wikimedia.org/wiki/File:Cat_7_Network_Cable_Markings.jpg",
    ),
    "心理健康教育": (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/Human_conduct%3B_a_textbook_in_general_philosophy_and_applied_psychology_for_students_in_high_schools_%281918%29_%2814765768675%29.jpg/960px-Human_conduct%3B_a_textbook_in_general_philosophy_and_applied_psychology_for_students_in_high_schools_%281918%29_%2814765768675%29.jpg",
        "https://commons.wikimedia.org/wiki/File:Human_conduct;_a_textbook_in_general_philosophy_and_applied_psychology_for_students_in_high_schools_(1918)_(14765768675).jpg",
    ),
}


def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(40), unique=True, nullable=False, index=True)
    nickname = db.Column(db.String(40), nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    avatar = db.Column(db.String(255))
    cover_image = db.Column(db.String(255))
    bio = db.Column(db.String(180), default="")
    role = db.Column(db.String(20), default="user", nullable=False)
    experience = db.Column(db.Integer, default=0, nullable=False)
    theme_preference = db.Column(db.String(12), default="light", nullable=False)
    default_activity_visibility = db.Column(db.String(20), default="public", nullable=False)
    deactivation_requested = db.Column(db.Boolean, default=False, nullable=False)
    deactivation_reason = db.Column(db.String(300), default="")
    deactivation_requested_at = db.Column(db.DateTime)
    last_login_date = db.Column(db.Date)
    account_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    posts = db.relationship("Post", back_populates="author", lazy="dynamic")
    post_comments = db.relationship("PostComment", back_populates="author", lazy="dynamic")
    course_reviews = db.relationship("CourseReview", back_populates="author", lazy="dynamic")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    @property
    def is_active(self) -> bool:
        return bool(self.account_active) and not self.has_active_punishment("ban")

    @property
    def avatar_url(self) -> str:
        if self.avatar:
            if self.avatar.startswith("http"):
                return self.avatar
            return url_for("static", filename=self.avatar)
        return f"https://api.dicebear.com/10.x/thumbs/svg?seed={self.username}"

    @property
    def cover_url(self) -> str:
        if self.cover_image:
            if self.cover_image.startswith("http"):
                return self.cover_image
            return url_for("static", filename=self.cover_image)
        return url_for("static", filename="assets/photos/profile/profile-student-book.jpg")

    def has_active_punishment(self, punishment_type_prefix: str | None = None) -> bool:
        now = utcnow()
        query = self.punishments.filter(
            Punishment.is_active.is_(True),
            Punishment.starts_at <= now,
            Punishment.ends_at >= now,
        )
        if punishment_type_prefix:
            query = query.filter(Punishment.type.like(f"{punishment_type_prefix}%"))
        return db.session.query(query.exists()).scalar()

    def __repr__(self) -> str:
        return f"<User {self.username}>"


class ExperienceLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    action = db.Column(db.String(60), nullable=False)
    points = db.Column(db.Integer, nullable=False)
    description = db.Column(db.String(180), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    user = db.relationship("User", backref=db.backref("experience_logs", lazy="dynamic"))


class Punishment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    admin_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    report_id = db.Column(db.Integer, db.ForeignKey("report.id"))
    type = db.Column(db.String(40), nullable=False)
    reason = db.Column(db.String(300), nullable=False)
    starts_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    ends_at = db.Column(db.DateTime, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)

    user = db.relationship("User", foreign_keys=[user_id], backref=db.backref("punishments", lazy="dynamic"))
    admin = db.relationship("User", foreign_keys=[admin_id])

    @property
    def is_current(self) -> bool:
        now = utcnow()
        return self.is_active and self.starts_at <= now <= self.ends_at


class PostCategory(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(30), unique=True, nullable=False)
    description = db.Column(db.String(120), default="")
    icon = db.Column(db.String(40), default="bi-chat-dots")
    color = db.Column(db.String(30), default="primary")
    sort_order = db.Column(db.Integer, default=0, nullable=False)

    posts = db.relationship("Post", back_populates="category", lazy="dynamic")


class Post(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    author_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("post_category.id"), nullable=False, index=True)
    title = db.Column(db.String(80), nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    author = db.relationship("User", back_populates="posts")
    category = db.relationship("PostCategory", back_populates="posts")
    images = db.relationship("PostImage", back_populates="post", cascade="all, delete-orphan", lazy="dynamic")
    comments = db.relationship("PostComment", back_populates="post", lazy="dynamic")
    likes = db.relationship("PostLike", back_populates="post", cascade="all, delete-orphan", lazy="dynamic")

    @property
    def like_count(self) -> int:
        return self.likes.count()

    @property
    def comment_count(self) -> int:
        return self.comments.filter_by(is_deleted=False).count()

    def liked_by(self, user: User) -> bool:
        if not user or not user.is_authenticated:
            return False
        return self.likes.filter_by(user_id=user.id).first() is not None


class PostImage(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(db.Integer, db.ForeignKey("post.id"), nullable=False, index=True)
    image_path = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    post = db.relationship("Post", back_populates="images")

    @property
    def url(self) -> str:
        return url_for("static", filename=self.image_path)


class PostComment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(db.Integer, db.ForeignKey("post.id"), nullable=False, index=True)
    author_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    parent_id = db.Column(db.Integer, db.ForeignKey("post_comment.id"), index=True)
    reply_to_id = db.Column(db.Integer, db.ForeignKey("post_comment.id"), index=True)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    post = db.relationship("Post", back_populates="comments")
    author = db.relationship("User", back_populates="post_comments")
    replies = db.relationship("PostComment", foreign_keys=[parent_id], backref=db.backref("parent", remote_side=[id]), lazy="dynamic", cascade="all")
    reply_to = db.relationship("PostComment", foreign_keys=[reply_to_id], remote_side=[id])
    likes = db.relationship("PostCommentLike", back_populates="comment", cascade="all, delete-orphan", lazy="dynamic")

    @property
    def like_count(self) -> int:
        return self.likes.count()

    def liked_by(self, user: User) -> bool:
        if not user or not user.is_authenticated:
            return False
        return self.likes.filter_by(user_id=user.id).first() is not None


class PostLike(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    post_id = db.Column(db.Integer, db.ForeignKey("post.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    post = db.relationship("Post", back_populates="likes")
    user = db.relationship("User", backref=db.backref("post_likes", lazy="dynamic"))

    __table_args__ = (db.UniqueConstraint("post_id", "user_id", name="uq_post_like"),)


class PostCommentLike(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    comment_id = db.Column(db.Integer, db.ForeignKey("post_comment.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    comment = db.relationship("PostComment", back_populates="likes")
    user = db.relationship("User", backref=db.backref("post_comment_likes", lazy="dynamic"))

    __table_args__ = (db.UniqueConstraint("comment_id", "user_id", name="uq_post_comment_like"),)


class Course(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False, index=True)
    teacher = db.Column(db.String(40), nullable=False, index=True)
    department = db.Column(db.String(80), default="")
    semester = db.Column(db.String(40), default="")
    description = db.Column(db.Text, default="")
    image_path = db.Column(db.String(500), default="")
    image_source = db.Column(db.String(500), default="")
    is_deleted = db.Column(db.Boolean, default=False, nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    reviews = db.relationship("CourseReview", back_populates="course", lazy="dynamic")

    __table_args__ = (db.UniqueConstraint("name", "teacher", name="uq_course_teacher"),)

    @property
    def review_count(self) -> int:
        return self.reviews.filter_by(is_deleted=False).count()

    @property
    def average_score(self) -> float:
        valid = self.reviews.filter_by(is_deleted=False).all()
        if not valid:
            return 0.0
        return round(sum(review.score for review in valid) / len(valid), 1)

    @property
    def latest_review(self) -> "CourseReview | None":
        return self.reviews.filter_by(is_deleted=False).order_by(CourseReview.created_at.desc()).first()

    @property
    def hot_review(self) -> "CourseReview | None":
        reviews = self.reviews.filter_by(is_deleted=False).all()
        if not reviews:
            return None
        return max(reviews, key=lambda review: (review.like_count, review.created_at))

    @property
    def image_value(self) -> str:
        return self.image_path or DEFAULT_COURSE_IMAGES.get(self.name, ("", ""))[0]

    @property
    def image_url(self) -> str:
        image = self.image_value
        if image:
            if image.startswith("http"):
                return image
            return url_for("static", filename=image)
        return url_for("static", filename="assets/photos/courses/courses-library-wide.jpg")

    @property
    def image_source_url(self) -> str:
        return self.image_source or DEFAULT_COURSE_IMAGES.get(self.name, ("", ""))[1]


class CourseReview(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    course_id = db.Column(db.Integer, db.ForeignKey("course.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    score = db.Column(db.Integer, nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    course = db.relationship("Course", back_populates="reviews")
    author = db.relationship("User", back_populates="course_reviews")
    replies = db.relationship("CourseReviewReply", back_populates="review", lazy="dynamic")
    likes = db.relationship("CourseReviewLike", back_populates="review", cascade="all, delete-orphan", lazy="dynamic")

    __table_args__ = (db.UniqueConstraint("course_id", "user_id", name="uq_course_review_user"),)

    @property
    def like_count(self) -> int:
        return self.likes.count()

    def liked_by(self, user: User) -> bool:
        if not user or not user.is_authenticated:
            return False
        return self.likes.filter_by(user_id=user.id).first() is not None


class CourseReviewReply(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    review_id = db.Column(db.Integer, db.ForeignKey("course_review.id"), nullable=False, index=True)
    author_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    parent_id = db.Column(db.Integer, db.ForeignKey("course_review_reply.id"), index=True)
    reply_to_id = db.Column(db.Integer, db.ForeignKey("course_review_reply.id"), index=True)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    review = db.relationship("CourseReview", back_populates="replies")
    author = db.relationship("User", backref=db.backref("course_review_replies", lazy="dynamic"))
    replies = db.relationship("CourseReviewReply", foreign_keys=[parent_id], backref=db.backref("parent", remote_side=[id]), lazy="dynamic", cascade="all")
    reply_to = db.relationship("CourseReviewReply", foreign_keys=[reply_to_id], remote_side=[id])
    likes = db.relationship("CourseReviewReplyLike", back_populates="reply", cascade="all, delete-orphan", lazy="dynamic")

    @property
    def like_count(self) -> int:
        return self.likes.count()

    def liked_by(self, user: User) -> bool:
        if not user or not user.is_authenticated:
            return False
        return self.likes.filter_by(user_id=user.id).first() is not None


class CourseReviewLike(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    review_id = db.Column(db.Integer, db.ForeignKey("course_review.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    review = db.relationship("CourseReview", back_populates="likes")
    user = db.relationship("User", backref=db.backref("course_review_likes", lazy="dynamic"))

    __table_args__ = (db.UniqueConstraint("review_id", "user_id", name="uq_course_review_like"),)


class CourseReviewReplyLike(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    reply_id = db.Column(db.Integer, db.ForeignKey("course_review_reply.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    reply = db.relationship("CourseReviewReply", back_populates="likes")
    user = db.relationship("User", backref=db.backref("course_review_reply_likes", lazy="dynamic"))

    __table_args__ = (db.UniqueConstraint("reply_id", "user_id", name="uq_course_review_reply_like"),)


class PersonalActivity(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    author_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    content = db.Column(db.Text, nullable=False)
    visibility = db.Column(db.String(20), default="public", nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    author = db.relationship("User", backref=db.backref("activities", lazy="dynamic"))
    images = db.relationship("PersonalActivityImage", back_populates="activity", cascade="all, delete-orphan", lazy="dynamic")
    likes = db.relationship("PersonalActivityLike", back_populates="activity", cascade="all, delete-orphan", lazy="dynamic")
    comments = db.relationship("PersonalActivityComment", back_populates="activity", lazy="dynamic")

    @property
    def like_count(self) -> int:
        return self.likes.count()

    @property
    def comment_count(self) -> int:
        return self.comments.filter_by(is_deleted=False).count()

    def liked_by(self, user: User) -> bool:
        if not user or not user.is_authenticated:
            return False
        return self.likes.filter_by(user_id=user.id).first() is not None


class PersonalActivityImage(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    activity_id = db.Column(db.Integer, db.ForeignKey("personal_activity.id"), nullable=False, index=True)
    image_path = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    activity = db.relationship("PersonalActivity", back_populates="images")

    @property
    def url(self) -> str:
        return url_for("static", filename=self.image_path)


class PersonalActivityLike(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    activity_id = db.Column(db.Integer, db.ForeignKey("personal_activity.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    activity = db.relationship("PersonalActivity", back_populates="likes")
    user = db.relationship("User", backref=db.backref("activity_likes", lazy="dynamic"))

    __table_args__ = (db.UniqueConstraint("activity_id", "user_id", name="uq_activity_like"),)


class PersonalActivityComment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    activity_id = db.Column(db.Integer, db.ForeignKey("personal_activity.id"), nullable=False, index=True)
    author_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    parent_id = db.Column(db.Integer, db.ForeignKey("personal_activity_comment.id"), index=True)
    reply_to_id = db.Column(db.Integer, db.ForeignKey("personal_activity_comment.id"), index=True)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    activity = db.relationship("PersonalActivity", back_populates="comments")
    author = db.relationship("User", backref=db.backref("activity_comments", lazy="dynamic"))
    replies = db.relationship(
        "PersonalActivityComment",
        foreign_keys=[parent_id],
        backref=db.backref("parent", remote_side=[id]),
        lazy="dynamic",
        cascade="all",
    )
    reply_to = db.relationship("PersonalActivityComment", foreign_keys=[reply_to_id], remote_side=[id])


class FriendRequest(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    sender_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    receiver_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    status = db.Column(db.String(20), default="pending", nullable=False)
    message = db.Column(db.String(160), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    handled_at = db.Column(db.DateTime)

    sender = db.relationship("User", foreign_keys=[sender_id], backref=db.backref("sent_friend_requests", lazy="dynamic"))
    receiver = db.relationship("User", foreign_keys=[receiver_id], backref=db.backref("received_friend_requests", lazy="dynamic"))


class Friendship(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    friend_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    is_deleted = db.Column(db.Boolean, default=False, nullable=False)

    user = db.relationship("User", foreign_keys=[user_id], backref=db.backref("friendships", lazy="dynamic"))
    friend = db.relationship("User", foreign_keys=[friend_id])

    __table_args__ = (db.UniqueConstraint("user_id", "friend_id", name="uq_friendship_pair"),)


class ChatMessage(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    sender_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    receiver_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    content = db.Column(db.Text, default="")
    image_path = db.Column(db.String(255))
    message_type = db.Column(db.String(20), default="text", nullable=False)
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    deleted_by_sender = db.Column(db.Boolean, default=False, nullable=False)
    deleted_by_receiver = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    sender = db.relationship("User", foreign_keys=[sender_id], backref=db.backref("sent_messages", lazy="dynamic"))
    receiver = db.relationship("User", foreign_keys=[receiver_id], backref=db.backref("received_messages", lazy="dynamic"))

    @property
    def image_url(self) -> str | None:
        if not self.image_path:
            return None
        return url_for("static", filename=self.image_path)


class Notification(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    type = db.Column(db.String(40), nullable=False)
    title = db.Column(db.String(80), nullable=False)
    content = db.Column(db.String(240), default="")
    target_type = db.Column(db.String(40))
    target_id = db.Column(db.Integer)
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)

    user = db.relationship("User", backref=db.backref("notifications", lazy="dynamic"))


class Report(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    reporter_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    reported_user_id = db.Column(db.Integer, db.ForeignKey("user.id"), index=True)
    target_type = db.Column(db.String(40), nullable=False)
    target_id = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(40), nullable=False)
    description = db.Column(db.String(300), default="")
    status = db.Column(db.String(30), default="pending", nullable=False, index=True)
    admin_id = db.Column(db.Integer, db.ForeignKey("user.id"))
    admin_note = db.Column(db.String(300), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False, index=True)
    handled_at = db.Column(db.DateTime)

    reporter = db.relationship("User", foreign_keys=[reporter_id], backref=db.backref("reports_made", lazy="dynamic"))
    reported_user = db.relationship("User", foreign_keys=[reported_user_id], backref=db.backref("reports_received", lazy="dynamic"))
    admin = db.relationship("User", foreign_keys=[admin_id])
    punishments = db.relationship("Punishment", backref="report", lazy="dynamic")


class AdminLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    action = db.Column(db.String(80), nullable=False)
    target_type = db.Column(db.String(40), nullable=False)
    target_id = db.Column(db.Integer, nullable=False)
    detail = db.Column(db.String(300), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    admin = db.relationship("User", backref=db.backref("admin_logs", lazy="dynamic"))


def punishment_end_for(punishment_type: str) -> datetime:
    now = utcnow()
    mapping = {
        "warning": now + timedelta(days=1),
        "no_comment": now + timedelta(days=3),
        "no_post": now + timedelta(days=3),
        "no_course_review": now + timedelta(days=3),
        "ban_1": now + timedelta(days=1),
        "ban_3": now + timedelta(days=3),
        "ban_7": now + timedelta(days=7),
    }
    return mapping.get(punishment_type, now + timedelta(days=1))
