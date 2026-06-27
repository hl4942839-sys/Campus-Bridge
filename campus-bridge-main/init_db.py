from datetime import UTC, datetime, timedelta
import argparse

from app import create_app
from app.extensions import db
from app.models import (
    ChatMessage,
    Course,
    CourseReview,
    CourseReviewReply,
    CourseReviewReplyLike,
    FriendRequest,
    Friendship,
    Notification,
    PersonalActivity,
    PersonalActivityComment,
    PersonalActivityLike,
    Post,
    PostCategory,
    PostComment,
    PostCommentLike,
    PostLike,
    Report,
    User,
    DEFAULT_COURSE_IMAGES,
)


def now():
    return datetime.now(UTC).replace(tzinfo=None)


CATEGORY_DATA = [
    ("打听求助", "问路、时间、流程和校园生活问题", "bi-question-circle", "primary"),
    ("二手闲置", "教材、台灯、耳机和宿舍好物", "bi-bag-heart", "warning"),
    ("恋爱交友", "认识新朋友，保持边界感", "bi-heart", "danger"),
    ("校园趣事", "食堂、宿舍、操场和日常小事", "bi-emoji-smile", "warning"),
    ("课程学习", "选课、作业、考试和资料互助", "bi-book", "info"),
    ("失物招领", "丢失和捡到物品登记", "bi-search", "info"),
    ("社团活动", "活动招募、排练和比赛通知", "bi-calendar-event", "success"),
    ("吐槽建议", "建设性吐槽和校园建议", "bi-megaphone", "secondary"),
]

USER_DATA = [
    ("admin", "校园管理员", "admin123456", "admin", 1200, "负责处理举报和维护社区秩序。"),
    ("user01", "奶茶不加冰", "user123456", "user", 180, "晚课前一定要买杯喝的。"),
    ("user02", "星河邮递员", "user123456", "user", 720, "喜欢在操场边散步。"),
    ("user03", "橘子汽水", "user123456", "user", 90, "正在适应早八。"),
    ("user04", "晚自习逃兵", "user123456", "user", 860, "图书馆三楼靠窗位常驻。"),
    ("user05", "小熊便利贴", "user123456", "user", 1560, "社团活动和志愿服务都参加。"),
    ("user06", "南门烤冷面", "user123456", "user", 650, "南门小吃地图维护者。"),
    ("user07", "代码写不完", "user123456", "user", 3100, "数据库作业救救我。"),
    ("user08", "今天也早八", "user123456", "user", 260, "每天都在和闹钟讲道理。"),
]

COURSE_DATA = [
    ("Web 后端开发", "胡老师", "计算机学院", "2025 秋", "Flask、数据库、用户认证和项目实践。"),
    ("数据库系统", "王老师", "计算机学院", "2025 春", "关系模型、SQL、事务和数据库设计。"),
    ("高等数学 A", "李老师", "数学学院", "2025 秋", "极限、微积分和级数基础。"),
    ("大学英语读写", "陈老师", "外国语学院", "2025 春", "读写训练、课堂展示和期末写作。"),
    ("数据结构", "赵老师", "计算机学院", "2025 秋", "线性表、树、图和基础算法。"),
    ("中国近现代史纲要", "刘老师", "马克思主义学院", "2025 春", "历史脉络、课堂讨论和开卷考试。"),
    ("概率论与数理统计", "周老师", "数学学院", "2025 秋", "概率模型、估计和假设检验。"),
    ("软件工程", "孙老师", "计算机学院", "2025 春", "需求、设计、测试和团队协作。"),
    ("体育 羽毛球", "郑老师", "体育部", "2025 秋", "基础步法、发球和双打配合。"),
    ("创新创业基础", "许老师", "管理学院", "2025 春", "商业计划书、路演和团队项目。"),
    ("计算机网络", "冯老师", "计算机学院", "2025 秋", "网络分层、路由、TCP/IP 和实验。"),
    ("心理健康教育", "唐老师", "学生发展中心", "2025 春", "压力管理、人际关系和自我认识。"),
]

POST_DATA = [
    ("打听求助", "有人知道三教 204 今天晚上几点关门吗？", "临时要排练展示，想确认一下教室会不会提前锁门。"),
    ("二手闲置", "出一本九成新的高数教材，附带笔记", "同济第七版，上学期用过，笔记比较全，南门或图书馆门口都能自取。"),
    ("课程学习", "求推荐王老师的数据库课，作业量大不大？", "想下学期选数据库系统，听说实验不少，有上过的同学说说吗。"),
    ("校园趣事", "今天食堂二楼的糖醋里脊还可以", "排队十分钟，味道居然在线，就是米饭有点硬。"),
    ("失物招领", "操场看台捡到一串钥匙", "有蓝色挂绳和一个小熊挂件，失主可以私信描述一下细节。"),
    ("社团活动", "摄影社周五晚上外拍招人", "路线是校门到湖边，带手机也可以，主要练构图和夜景。"),
    ("吐槽建议", "建议图书馆自习区增加插座排查", "三楼东侧好几个插座没电，复习周真的很需要。"),
    ("恋爱交友", "周末有人一起去看毕业音乐会吗？", "票已经抢到了，想找同校同学一起去，结束后可以顺路吃夜宵。"),
    ("课程学习", "Web 后端开发项目可以用 SQLite 吗？", "看任务书没有限制数据库类型，想确认 SQLite 是否足够提交课程作业。"),
    ("打听求助", "南门打印店周日开门吗？", "明天早上要交材料，今晚可能来不及印。"),
]


def make_user(username, nickname, password, role, experience, bio):
    email = "3314926317@qq.com" if username == "admin" else f"{username}@campus-bridge.local"
    user = User(username=username, email=email, nickname=nickname, role=role, experience=experience, bio=bio)
    user.set_password(password)
    user.avatar = f"https://api.dicebear.com/10.x/thumbs/svg?seed={username}-{nickname}"
    if username in {"user02", "user05"}:
        user.default_activity_visibility = "friends"
    return user


def seed(reset=False):
    app = create_app()
    with app.app_context():
      if reset:
          db.drop_all()
      db.create_all()

      if User.query.first():
          print("数据库已有数据，如需重置请运行：python init_db.py --reset")
          return

      categories = []
      for index, (name, description, icon, color) in enumerate(CATEGORY_DATA, start=1):
          category = PostCategory(name=name, description=description, icon=icon, color=color, sort_order=index)
          db.session.add(category)
          categories.append(category)

      users = []
      for data in USER_DATA:
          user = make_user(*data)
          db.session.add(user)
          users.append(user)

      courses = []
      for data in COURSE_DATA:
          image_path, image_source = DEFAULT_COURSE_IMAGES.get(data[0], ("", ""))
          course = Course(
              name=data[0],
              teacher=data[1],
              department=data[2],
              semester=data[3],
              description=data[4],
              image_path=image_path,
              image_source=image_source,
          )
          db.session.add(course)
          courses.append(course)

      db.session.flush()
      category_by_name = {category.name: category for category in categories}
      normal_users = [user for user in users if not user.is_admin]

      posts = []
      for index, (category_name, title, content) in enumerate(POST_DATA):
          author = normal_users[index % len(normal_users)]
          post = Post(
              category=category_by_name[category_name],
              author=author,
              title=title,
              content=content,
              created_at=now() - timedelta(hours=index * 3),
          )
          db.session.add(post)
          posts.append(post)

      db.session.flush()

      for index, post in enumerate(posts):
          commenters = [user for user in normal_users if user.id != post.author_id][:3]
          for offset, user in enumerate(commenters):
              comment = PostComment(
                  post=post,
                  author=user,
                  content=[
                      "我也想知道，蹲一个回复。",
                      "这个我上周刚处理过，可以去教务系统看通知。",
                      "建议直接问楼下值班老师，比较稳。",
                  ][offset],
                  created_at=post.created_at + timedelta(minutes=20 + offset * 12),
              )
              db.session.add(comment)
      db.session.flush()

      all_comments = PostComment.query.all()
      for index, comment in enumerate(all_comments[:12]):
          replier = normal_users[(index + 2) % len(normal_users)]
          db.session.add(
              PostComment(
                  post=comment.post,
                  author=replier,
                  parent=comment,
                  content="谢谢，我去试试。",
                  created_at=comment.created_at + timedelta(minutes=18),
              )
          )

      for index, post in enumerate(posts):
          for user in normal_users[: 2 + (index % 4)]:
              if user.id != post.author_id:
                  db.session.add(PostLike(post=post, user=user, created_at=now() - timedelta(hours=index)))

      for index, comment in enumerate(all_comments[:20]):
          user = normal_users[(index + 3) % len(normal_users)]
          if user.id != comment.author_id:
              db.session.add(PostCommentLike(comment=comment, user=user))

      review_texts = [
          "课堂节奏比较稳，作业能跟上就很有收获。",
          "老师讲得细，期末复习资料也比较明确。",
          "实验不少，但每次都能对应到课堂内容。",
          "适合认真听课的人，平时分不要丢。",
          "小组展示占比不低，最好提前找好队友。",
      ]
      for c_index, course in enumerate(courses):
          for r_index in range(3):
              user = normal_users[(c_index + r_index) % len(normal_users)]
              score = max(6, min(10, 10 - ((c_index + r_index) % 5)))
              db.session.add(
                  CourseReview(
                      course=course,
                      author=user,
                      score=score,
                      content=review_texts[(c_index + r_index) % len(review_texts)],
                      created_at=now() - timedelta(days=c_index, hours=r_index),
                  )
              )
      db.session.flush()

      all_reviews = CourseReview.query.order_by(CourseReview.created_at.desc()).all()
      for index, review in enumerate(all_reviews[:12]):
          replier = normal_users[(index + 2) % len(normal_users)]
          reply = CourseReviewReply(
              review=review,
              author=replier,
              content=[
                  "这个评价挺准的，我上课感受差不多 [yd:thumb]",
                  "想问下实验需要提前装哪些环境？[yd:thinking]",
                  "期末复习可以重点看老师给的提纲。",
              ][index % 3],
              created_at=review.created_at + timedelta(minutes=35 + index),
          )
          db.session.add(reply)
      db.session.flush()

      all_review_replies = CourseReviewReply.query.all()
      for index, reply in enumerate(all_review_replies[:10]):
          liker = normal_users[(index + 4) % len(normal_users)]
          if liker.id != reply.author_id:
              db.session.add(CourseReviewReplyLike(reply=reply, user=liker))

      for user_a, user_b in [
          (normal_users[0], normal_users[1]),
          (normal_users[0], normal_users[2]),
          (normal_users[1], normal_users[2]),
          (normal_users[3], normal_users[4]),
      ]:
          db.session.add(Friendship(user=user_a, friend=user_b))
          db.session.add(Friendship(user=user_b, friend=user_a))

      db.session.add(FriendRequest(sender=normal_users[5], receiver=normal_users[0], message="你好，想问问数据库作业。"))
      db.session.add(FriendRequest(sender=normal_users[6], receiver=normal_users[1], message="看到你也选了后端开发，想交流一下。"))

      db.session.add(ChatMessage(sender=normal_users[0], receiver=normal_users[1], content="今晚图书馆还有位置吗？[yd:thinking]"))
      db.session.add(ChatMessage(sender=normal_users[1], receiver=normal_users[0], content="三楼靠窗还有几个，早点来。", is_read=False))
      db.session.add(ChatMessage(sender=normal_users[2], receiver=normal_users[0], content="钥匙那个帖子是你发的吗？我帮你转到班群了。", is_read=False))
      db.session.add(ChatMessage(sender=normal_users[2], receiver=normal_users[1], content="我也到图书馆了，给你占了边上的位子 [yd:smile]", is_read=False))

      activities = []
      activity_data = [
          (normal_users[0], "晚课前在图书馆门口碰到小组同学，顺手把展示提纲定了 [yd:smile]", "public"),
          (normal_users[1], "这周只想把数据库实验写完，别再加需求了 [yd:awkward]", "friends"),
          (normal_users[2], "早八之后的第一杯豆浆救了我 [yd:thumb]", "public"),
          (normal_users[3], "今天三楼靠窗位很安静，适合补论文。", "private"),
      ]
      for index, (author, content, visibility) in enumerate(activity_data):
          activity = PersonalActivity(
              author=author,
              content=content,
              visibility=visibility,
              created_at=now() - timedelta(hours=2 + index),
          )
          db.session.add(activity)
          activities.append(activity)
      db.session.flush()

      for index, activity in enumerate(activities[:3]):
          commenter = normal_users[(index + 3) % len(normal_users)]
          if commenter.id != activity.author_id:
              db.session.add(
                  PersonalActivityComment(
                      activity=activity,
                      author=commenter,
                      content="看到这个太真实了 [yd:laugh]",
                      created_at=activity.created_at + timedelta(minutes=18),
                  )
              )
          liker = normal_users[(index + 4) % len(normal_users)]
          if liker.id != activity.author_id:
              db.session.add(PersonalActivityLike(activity=activity, user=liker))

      normal_users[2].deactivation_requested = True
      normal_users[2].deactivation_reason = "准备换一个账号重新整理个人资料。"
      normal_users[2].deactivation_requested_at = now() - timedelta(hours=4)

      db.session.add(Notification(user=normal_users[0], type="comment", title="有人评论了你的帖子", content=posts[0].title, target_type="post", target_id=posts[0].id))
      db.session.add(Notification(user=normal_users[0], type="friend_request", title="你收到一条好友申请", content=normal_users[5].nickname, target_type="friend_request", target_id=1))
      db.session.add(Notification(user=normal_users[1], type="course_like", title="你的课程评价收到了点赞", content=courses[0].name, target_type="course", target_id=courses[0].id))

      db.session.add(
          Report(
              reporter=normal_users[2],
              reported_user=posts[6].author,
              target_type="post",
              target_id=posts[6].id,
              reason="不当内容",
              description="建议管理员看一下标题和正文是否需要调整。",
          )
      )
      db.session.add(
          Report(
              reporter=normal_users[4],
              reported_user=normal_users[7],
              target_type="user",
              target_id=normal_users[7].id,
              reason="其他",
              description="主页签名看起来像广告，麻烦确认。",
          )
      )

      db.session.commit()
      print("Campus Bridge 数据库初始化完成。")
      print("管理员：admin / admin123456")
      print("普通用户：user01 / user123456")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="删除旧表并重新初始化")
    args = parser.parse_args()
    seed(reset=args.reset)
