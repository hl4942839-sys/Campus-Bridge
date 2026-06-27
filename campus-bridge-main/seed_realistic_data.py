from __future__ import annotations

import argparse
import json
import math
import random
import re
import shutil
import time
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Iterable

import requests

from app import create_app
from app.extensions import db
from app.models import (
    AdminLog,
    ChatMessage,
    Course,
    CourseReview,
    CourseReviewLike,
    CourseReviewReply,
    CourseReviewReplyLike,
    ExperienceLog,
    FriendRequest,
    Friendship,
    Notification,
    PersonalActivity,
    PersonalActivityComment,
    PersonalActivityImage,
    PersonalActivityLike,
    Post,
    PostCategory,
    PostComment,
    PostCommentLike,
    PostImage,
    PostLike,
    Report,
    User,
)


RNG = random.Random(20260614)
USER_AGENT = "CampusBridgeRealisticSeed/2026.06 (coursework demo; local academic project; contact: local@example.invalid)"
CORE_PASSWORD = "user123456"
ADMIN_PASSWORD = "admin123456"
BACKGROUND_USER_COUNT = 340
REPORT_PATH = Path("REALISTIC_SEED_DATA.md")
CREDITS_PATH = Path("ASSET_CREDITS.md")
ASSET_MANIFEST_PATH = Path("app/static/assets/photos/seed/asset_manifest.json")


def now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def slugify(value: str) -> str:
    value = re.sub(r"[^a-zA-Z0-9]+", "-", value.lower()).strip("-")
    return value or "asset"


def first_digit(value: int) -> int:
    value = abs(int(value))
    while value >= 10:
        value //= 10
    return value


def benford_digit_pool(size: int) -> list[int]:
    expected = {digit: math.log10(1 + 1 / digit) for digit in range(1, 10)}
    raw_counts = {digit: expected[digit] * size for digit in range(1, 10)}
    counts = {digit: int(raw_counts[digit]) for digit in range(1, 10)}
    missing = size - sum(counts.values())
    remainders = sorted(((raw_counts[digit] - counts[digit], digit) for digit in range(1, 10)), reverse=True)
    for _, digit in remainders[:missing]:
        counts[digit] += 1
    digits = [digit for digit, count in counts.items() for _ in range(count)]
    RNG.shuffle(digits)
    return digits


def benford_numbers(size: int, low: int, high: int) -> list[int]:
    numbers: list[int] = []
    for digit in benford_digit_pool(size):
        candidates = []
        power = 0
        while digit * (10**power) <= high:
            start = digit * (10**power)
            end = min((digit + 1) * (10**power) - 1, high)
            if end >= low:
                candidates.append((max(start, low), end))
            power += 1
        if not candidates:
            candidates.append((low, high))
        start, end = RNG.choice(candidates)
        numbers.append(RNG.randint(start, end))
    RNG.shuffle(numbers)
    return numbers


def benford_summary(values: Iterable[int]) -> dict[int, int]:
    counter: Counter[int] = Counter()
    for value in values:
        if value:
            counter[first_digit(value)] += 1
    return {digit: counter.get(digit, 0) for digit in range(1, 10)}


@dataclass
class SeedAsset:
    key: str
    filename: str
    rel_path: str
    title: str
    source_url: str
    license_name: str
    artist: str

    def as_dict(self) -> dict[str, str]:
        return {
            "key": self.key,
            "filename": self.filename,
            "rel_path": self.rel_path,
            "title": self.title,
            "source_url": self.source_url,
            "license_name": self.license_name,
            "artist": self.artist,
        }


class AssetLibrary:
    SEARCHES = {
        "campus_walk": "university campus students walking",
        "library_study": "university library students study",
        "cafeteria": "university cafeteria students",
        "classroom": "university classroom students",
        "lecture_hall": "university lecture hall students",
        "computer_lab": "university computer lab students",
        "dorm_room": "college dorm room students",
        "sports_field": "university sports field students",
        "badminton": "badminton court students university",
        "bulletin_board": "university bulletin board campus",
        "books_table": "textbooks books on table university",
        "night_campus": "university campus night students",
        "student_center": "university student center students",
        "study_table": "students studying table library university",
        "lost_keys": "keys bench campus",
        "campus_bus": "university bus stop students",
        "canteen_food": "cafeteria food tray university",
        "club_activity": "student club activity university",
        "campus_steps": "students campus steps university",
        "lab_equipment": "university laboratory students",
        "bookstore": "university bookstore textbooks",
        "presentation": "students presentation classroom university",
        "concert": "university student concert hall",
        "rainy_campus": "university campus rain students",
    }

    FALLBACKS = {
        "campus_walk": "assets/photos/campus/campus-tree-walk.jpg",
        "library_study": "assets/photos/courses/courses-library-suzzallo.jpg",
        "cafeteria": "assets/photos/detail/campus-student-center.jpg",
        "classroom": "assets/photos/courses/courses-library-wide.jpg",
        "lecture_hall": "assets/photos/courses/courses-library-wide.jpg",
        "computer_lab": "assets/photos/detail/campus-student-center.jpg",
        "dorm_room": "assets/photos/profile/profile-student-book.jpg",
        "sports_field": "assets/photos/campus/campus-archway-students.jpg",
        "badminton": "assets/photos/campus/campus-tree-walk.jpg",
        "bulletin_board": "assets/photos/forum/forum-bulletin-board.jpg",
        "books_table": "assets/photos/courses/courses-library-wide.jpg",
        "night_campus": "assets/photos/chat/chat-campus-building.jpg",
        "student_center": "assets/photos/detail/campus-student-center.jpg",
        "study_table": "assets/photos/courses/courses-library-suzzallo.jpg",
        "lost_keys": "assets/photos/forum/forum-bulletin-board.jpg",
        "campus_bus": "assets/photos/campus/campus-archway-students.jpg",
        "canteen_food": "assets/photos/detail/campus-student-center.jpg",
        "club_activity": "assets/photos/campus/campus-tree-walk.jpg",
        "campus_steps": "assets/photos/profile/profile-campus-steps.jpg",
        "lab_equipment": "assets/photos/detail/campus-student-center.jpg",
        "bookstore": "assets/photos/courses/courses-library-wide.jpg",
        "presentation": "assets/photos/courses/courses-library-suzzallo.jpg",
        "concert": "assets/photos/campus/campus-archway-students.jpg",
        "rainy_campus": "assets/photos/chat/chat-campus-building.jpg",
    }

    PREFERRED_COMMONS_TITLES = {
        "books_table": "File:Stack of books on table.jpg",
        "bookstore": "File:Books on a shelf 2.jpg",
        "lost_keys": "File:Close-up of keys.jpg",
    }

    def __init__(self, app):
        self.app = app
        self.app_static = Path(app.static_folder)
        self.frontend_static = Path(app.root_path).parent / "frontend" / "public" / "static"
        self.assets: dict[str, SeedAsset] = {}

    def rel(self, key: str) -> str:
        return self.assets[key].rel_path

    def prepare(self, refresh: bool = False) -> dict[str, SeedAsset]:
        (self.app_static / "assets" / "photos" / "seed").mkdir(parents=True, exist_ok=True)
        (self.frontend_static / "assets" / "photos" / "seed").mkdir(parents=True, exist_ok=True)
        manifest = self._read_manifest()
        for key, query in self.SEARCHES.items():
            self.assets[key] = self._download_or_fallback(key, query, refresh, manifest)
        self._write_manifest()
        self._write_credits()
        return self.assets

    def _download_or_fallback(self, key: str, query: str, refresh: bool, manifest: dict[str, dict[str, str]]) -> SeedAsset:
        filename = f"{slugify(key)}.jpg"
        rel_path = f"assets/photos/seed/{filename}"
        app_target = self.app_static / rel_path
        frontend_target = self.frontend_static / rel_path
        if app_target.exists() and frontend_target.exists() and not refresh:
            if key in manifest:
                return SeedAsset(**manifest[key])
            return SeedAsset(key, filename, rel_path, f"Cached Commons image for {query}", "cached", "see ASSET_CREDITS", "Wikimedia Commons")

        try:
            metadata = self._preferred_commons_image(key) or self._commons_image(query)
            image_bytes = self._fetch(metadata["download_url"])
            app_target.write_bytes(image_bytes)
            frontend_target.write_bytes(image_bytes)
            return SeedAsset(
                key=key,
                filename=filename,
                rel_path=rel_path,
                title=metadata["title"],
                source_url=metadata["description_url"],
                license_name=metadata["license_name"],
                artist=metadata["artist"],
            )
        except Exception as exc:
            fallback = self.FALLBACKS[key]
            app_source = self.app_static / fallback
            frontend_source = self.frontend_static / fallback
            if not app_source.exists() and frontend_source.exists():
                app_source = frontend_source
            if not app_source.exists():
                raise RuntimeError(f"No image available for {key}: {exc}") from exc
            shutil.copy2(app_source, app_target)
            shutil.copy2(app_target, frontend_target)
            return SeedAsset(
                key=key,
                filename=filename,
                rel_path=rel_path,
                title=f"Fallback local asset for {query}",
                source_url=fallback,
                license_name="see existing project credits",
                artist="Campus Bridge existing assets",
            )

    def _preferred_commons_image(self, key: str) -> dict[str, str] | None:
        title = self.PREFERRED_COMMONS_TITLES.get(key)
        if not title:
            return None
        params = {
            "action": "query",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 1280,
            "format": "json",
            "formatversion": 2,
        }
        response = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=24,
        )
        response.raise_for_status()
        pages = response.json().get("query", {}).get("pages", [])
        if not pages or pages[0].get("missing"):
            return None
        page = pages[0]
        info = (page.get("imageinfo") or [{}])[0]
        ext = info.get("extmetadata") or {}
        return {
            "title": page.get("title", title),
            "download_url": info.get("thumburl") or info.get("url"),
            "description_url": info.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{title.replace(' ', '_')}",
            "license_name": self._meta_plain(ext.get("LicenseShortName", {}).get("value", "Wikimedia Commons")),
            "artist": self._meta_plain(ext.get("Artist", {}).get("value", "Wikimedia Commons")),
        }

    def _commons_image(self, query: str) -> dict[str, str]:
        params = {
            "action": "query",
            "generator": "search",
            "gsrsearch": query,
            "gsrnamespace": 6,
            "gsrlimit": 12,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 1280,
            "format": "json",
            "formatversion": 2,
        }
        response = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=24,
        )
        response.raise_for_status()
        pages = response.json().get("query", {}).get("pages", [])
        RNG.shuffle(pages)
        for page in pages:
            info = (page.get("imageinfo") or [{}])[0]
            mime = info.get("mime", "")
            if mime not in {"image/jpeg", "image/png", "image/webp"}:
                continue
            ext = info.get("extmetadata") or {}
            title = page.get("title", "Wikimedia Commons image")
            artist = self._meta_plain(ext.get("Artist", {}).get("value", "Wikimedia Commons"))
            license_name = self._meta_plain(ext.get("LicenseShortName", {}).get("value", "Wikimedia Commons"))
            return {
                "title": title,
                "download_url": info.get("thumburl") or info.get("url"),
                "description_url": info.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{title.replace(' ', '_')}",
                "license_name": license_name,
                "artist": artist,
            }
        raise RuntimeError(f"No usable Commons image for query: {query}")

    def _fetch(self, url: str) -> bytes:
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            "Referer": "https://commons.wikimedia.org/",
        }
        candidates = [url]
        if "/thumb/" in url:
            original_url = re.sub(r"/thumb(/[^/]+/[^/]+/.+?)/[^/]+$", r"\1", url)
            candidates.append(original_url)
        errors: list[str] = []
        for candidate in dict.fromkeys(candidates):
            for attempt in range(3):
                response = requests.get(candidate, headers=headers, timeout=30)
                if response.status_code == 429:
                    retry_after = response.headers.get("Retry-After")
                    wait = int(retry_after) if retry_after and retry_after.isdigit() else 2 + attempt * 2
                    errors.append(f"429 for {candidate}")
                    time.sleep(wait)
                    continue
                try:
                    response.raise_for_status()
                except requests.HTTPError as exc:
                    errors.append(f"{response.status_code} for {candidate}: {exc}")
                    break
                content_type = response.headers.get("content-type", "")
                content = response.content
                if "image" in content_type and len(content) >= 1024:
                    time.sleep(0.35)
                    return content
                errors.append(f"not image or too small for {candidate}: {content_type} {len(content)}")
                break
        raise RuntimeError("; ".join(errors) or f"Could not download {url}")

    def _meta_plain(self, value: str) -> str:
        value = re.sub(r"<[^>]+>", "", value or "")
        value = re.sub(r"\s+", " ", value).strip()
        return value[:160] or "Wikimedia Commons"

    def _read_manifest(self) -> dict[str, dict[str, str]]:
        if not ASSET_MANIFEST_PATH.exists():
            return {}
        try:
            data = json.loads(ASSET_MANIFEST_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return data if isinstance(data, dict) else {}

    def _write_manifest(self) -> None:
        ASSET_MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
        data = {key: asset.as_dict() for key, asset in sorted(self.assets.items())}
        ASSET_MANIFEST_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def _write_credits(self) -> None:
        lines = [
            "## 2026-06 realistic seed campus assets",
            "",
            "The realistic demo seed downloaded these campus-scene images from Wikimedia Commons when available. Files are stored under `app/static/assets/photos/seed/` and mirrored to `frontend/public/static/assets/photos/seed/`.",
            "",
        ]
        for asset in sorted(self.assets.values(), key=lambda item: item.key):
            lines.append(f"- `{asset.rel_path}`: {asset.title}, {asset.artist}, {asset.license_name}, `{asset.source_url}`.")
        lines.append("")
        block = "\n".join(lines)
        if CREDITS_PATH.exists():
            text = CREDITS_PATH.read_text(encoding="utf-8")
        else:
            text = "# Asset Credits\n\n"
        marker = "## 2026-06 realistic seed campus assets"
        if marker in text:
            text = text[: text.index(marker)].rstrip() + "\n\n" + block
        else:
            text = text.rstrip() + "\n\n" + block
        CREDITS_PATH.write_text(text, encoding="utf-8")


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


CORE_USERS = [
    ("admin", "校园值班员阿桥", ADMIN_PASSWORD, "admin", "负责处理举报、维护课程信息和社区秩序。", "campus_steps", "light"),
    ("user01", "北门拿铁", CORE_PASSWORD, "user", "选课前会把评价区翻到最后一页。", "library_study", "light"),
    ("user02", "三教靠窗位", CORE_PASSWORD, "user", "常驻三教自习室，偶尔帮同学占座。", "study_table", "dark"),
    ("user03", "橙子汽水罐", CORE_PASSWORD, "user", "早八幸存者，正在学会提前睡觉。", "campus_walk", "light"),
    ("user04", "南门烤冷面", CORE_PASSWORD, "user", "南门小吃地图维护者。", "canteen_food", "light"),
    ("user05", "社团排练表", CORE_PASSWORD, "user", "摄影社和志愿队双线奔跑。", "club_activity", "dark"),
    ("user06", "图书馆巡航", CORE_PASSWORD, "user", "看到空位会忍不住发动态。", "library_study", "light"),
    ("user07", "DDL缓冲区", CORE_PASSWORD, "user", "数据库实验和后端项目都在追我。", "computer_lab", "dark"),
    ("user08", "操场慢跑机", CORE_PASSWORD, "user", "晚饭后绕操场三圈，顺手看校园通知。", "sports_field", "light"),
    ("user09", "湖边背单词", CORE_PASSWORD, "user", "英语读写课展示焦虑中。", "campus_walk", "light"),
    ("user10", "东区打印店", CORE_PASSWORD, "user", "打印店开门时间观察员。", "bulletin_board", "light"),
    ("user11", "实验楼灯还亮", CORE_PASSWORD, "user", "喜欢把配置问题写成教程。", "lab_equipment", "dark"),
    ("user12", "校车末班车", CORE_PASSWORD, "user", "赶车经验丰富，路线消息可靠。", "campus_bus", "light"),
    ("user13", "雨天伞架", CORE_PASSWORD, "user", "下雨天负责提醒大家带伞。", "rainy_campus", "light"),
    ("user14", "羽毛球拍线", CORE_PASSWORD, "user", "体育课认真派，双打缺搭子。", "badminton", "dark"),
    ("user15", "讲座前排", CORE_PASSWORD, "user", "讲座、路演和社团活动都想听。", "lecture_hall", "light"),
]


COURSE_DATA = [
    ("Web 后端开发", "胡老师", "计算机学院", "2026 春", "Flask、数据库、接口认证和团队项目实践。", "computer_lab"),
    ("数据库系统", "王老师", "计算机学院", "2026 春", "关系模型、SQL、事务、索引和数据库设计。", "books_table"),
    ("高等数学 A", "李老师", "数学学院", "2025 秋", "极限、微积分、级数与综合训练。", "books_table"),
    ("大学英语读写", "陈老师", "外国语学院", "2026 春", "阅读、写作、课堂展示和过程性评价。", "library_study"),
    ("数据结构", "赵老师", "计算机学院", "2025 秋", "线性表、树、图、排序和基础算法。", "computer_lab"),
    ("中国近现代史纲要", "刘老师", "马克思主义学院", "2025 春", "历史脉络、课堂讨论和材料分析。", "lecture_hall"),
    ("概率论与数理统计", "周老师", "数学学院", "2026 春", "概率模型、估计、假设检验和统计软件。", "books_table"),
    ("软件工程", "孙老师", "计算机学院", "2025 春", "需求、设计、测试和团队协作流程。", "presentation"),
    ("体育 羽毛球", "郑老师", "体育部", "2026 春", "基础步法、发球、网前球和双打配合。", "badminton"),
    ("创新创业基础", "许老师", "管理学院", "2025 春", "商业计划书、用户访谈、路演和团队项目。", "presentation"),
    ("计算机网络", "冯老师", "计算机学院", "2025 秋", "网络分层、路由、TCP/IP 和实验抓包。", "computer_lab"),
    ("心理健康教育", "唐老师", "学生发展中心", "2026 春", "压力管理、人际关系和自我认识。", "student_center"),
    ("Python 数据分析", "袁老师", "统计学院", "2026 春", "Pandas、可视化、数据清洗和小组报告。", "computer_lab"),
    ("人工智能导论", "何老师", "计算机学院", "2026 秋", "搜索、机器学习、神经网络和伦理讨论。", "lab_equipment"),
    ("操作系统", "罗老师", "计算机学院", "2026 春", "进程、内存、文件系统和线程同步实验。", "computer_lab"),
    ("移动应用开发", "梁老师", "软件学院", "2026 秋", "移动端界面、状态管理、接口联调和发布。", "presentation"),
    ("大学物理 B", "顾老师", "物理学院", "2025 秋", "力学、电磁学和实验报告规范。", "lab_equipment"),
    ("线性代数", "林老师", "数学学院", "2026 春", "矩阵、线性空间、特征值和应用题。", "books_table"),
    ("离散数学", "邱老师", "计算机学院", "2025 秋", "命题逻辑、集合、图论和证明训练。", "books_table"),
    ("马克思主义基本原理", "宋老师", "马克思主义学院", "2026 春", "理论框架、课堂讨论和材料阅读。", "lecture_hall"),
    ("学术写作与表达", "叶老师", "通识教育中心", "2026 春", "论文结构、引用规范和课堂展示。", "library_study"),
    ("视觉传达基础", "姚老师", "艺术学院", "2025 秋", "版式、色彩、字体和海报作业。", "club_activity"),
    ("经济学原理", "韩老师", "经济学院", "2026 春", "供需、市场结构、宏观指标和案例分析。", "lecture_hall"),
    ("机器学习实践", "田老师", "人工智能学院", "2026 秋", "特征工程、模型评估和课程项目。", "computer_lab"),
    ("Java 程序设计", "孟老师", "软件学院", "2025 秋", "面向对象、集合、异常、GUI 和小项目。", "computer_lab"),
    ("嵌入式系统", "潘老师", "电子信息学院", "2026 春", "单片机、传感器、串口和硬件调试。", "lab_equipment"),
]


POST_BLUEPRINTS = [
    ("打听求助", "今晚三教 204 还能借到投影吗？", "我们小组明天要做创新创业路演，PPT 里有一段原型演示，想今晚再完整跑一遍。教务系统只写了教室空闲，没有写设备状态。有人这两天晚上用过三教 204 吗？如果投影不稳定，我就提前去借移动投影。", ["classroom", "presentation"]),
    ("课程学习", "数据库系统实验三踩坑记录：外键不是报错才算问题", "昨晚把实验三从头改了一遍，发现最麻烦的不是 SQL 写不出来，而是测试数据太理想。外键、唯一约束、空值都要提前想清楚，不然页面看着能跑，换一组数据就崩。整理了几条排查顺序，后面如果有人卡在同样地方可以参考。", ["computer_lab", "books_table"]),
    ("校园趣事", "南门烤冷面阿姨今天给我多加了一勺酱", "下课冲到南门，排队的时候前面同学一直在讨论概率论小测。阿姨听见我们说“这题太干了”，默默说了一句“那给你们多加点酱”。这大概就是校园生活里很小但很救命的瞬间。", ["canteen_food"]),
    ("二手闲置", "出一套高数和线代教材，笔记比较认真", "高数 A 和线性代数都已经结课，书边角有一点使用痕迹，但重点页贴了索引，错题也用便利贴标出来了。适合想复习但不想从零画重点的同学。图书馆或北门都可以当面看书。", ["books_table", "library_study"]),
    ("失物招领", "操场东侧看台捡到一串钥匙", "钥匙上有蓝色挂绳，一个银色 U 盘，还有一个校园卡套。已经交到体育馆值班室，失主可以带学生证去认领。担心 U 盘里有作业，所以也在这里发一下。", ["sports_field", "lost_keys"]),
    ("社团活动", "摄影社周五夜景外拍，手机也可以来", "这周五晚上七点在校门口集合，路线是主楼、湖边和学生中心。重点练构图、长曝光和低光环境下怎么稳住画面。没有相机也没关系，手机能调曝光就够用。", ["night_campus", "club_activity"]),
    ("吐槽建议", "图书馆三楼东侧插座建议集中检修", "最近复习周人多，三楼东侧靠墙那排插座有几个没电，同学们坐下才发现电脑撑不了多久。建议后勤可以贴一个临时提示，或者集中检修一下，避免大家来回换座位影响别人。", ["library_study", "study_table"]),
    ("恋爱交友", "周末毕业音乐会还有人一起去吗？", "朋友临时去不了，多出来一张票。不是相亲帖，只是想找个同校同学一起听，结束后可以顺路去南门吃点东西。希望对方准时、别在演出中途一直刷手机。", ["concert", "night_campus"]),
    ("打听求助", "东区打印店周日早上几点开？", "学院材料周一早上八点半前要交，我今晚可能来不及打印。东区那家打印店周日早上会开吗？如果不开，校内还有哪里能自助打印彩色封面？", ["bulletin_board"]),
    ("课程学习", "Web 后端项目到底要不要写完整后台？", "任务书强调前后端分离和 RESTful API，我理解后台管理至少要覆盖用户、帖子、评论和课程信息。想问问大家是不是都准备做管理员页面？如果只写接口不做后台界面，会不会验收时不方便展示？", ["computer_lab", "presentation"]),
    ("校园趣事", "校车末班车司机等了我们三十秒", "从实验楼出来已经快到点了，四个人一路小跑到站台，司机师傅看见我们挥手就停了一下。虽然只是三十秒，但在拎着电脑和实验板的晚上真的很感动。", ["campus_bus", "night_campus"]),
    ("课程学习", "人工智能导论第一次作业比想象中开放", "题目不是纯推公式，要结合校园场景设计一个简单智能服务。我准备写图书馆座位预测，但发现数据来源很难讲清楚。有没有同学选了更容易落地的方向？", ["library_study", "lab_equipment"]),
    ("社团活动", "志愿队这周招募图书馆引导员", "主要是在新生参观日帮忙指路、维持队伍和介绍自习区规则。时间是周六上午，能盖志愿时长。之前参加过的同学说不累，但要提前熟悉楼层。", ["library_study", "campus_steps"]),
    ("二手闲置", "出一个九成新的宿舍小台灯", "去年双十一买的，三档亮度，可以夹在床边。因为换了带显示器灯的桌面，现在用不上了。北区宿舍楼下自取，价格随缘。", ["dorm_room"]),
    ("吐槽建议", "雨天教学楼门口伞架真的不够用", "今天上午一场雨，二教门口伞架基本爆满，很多伞只能靠墙放。下课时大家互相找伞，有几把还被踩弯了。能不能在雨季临时加几个架子？", ["rainy_campus", "campus_steps"]),
    ("课程学习", "操作系统实验环境搭好了，记录一下版本", "如果你用的是 Windows，建议先把 WSL 和编译工具链确认好，再开项目。不然第一次实验看似只是跑 demo，实际会被路径、权限和换行符消耗很多时间。我把自己用的版本写在评论里。", ["computer_lab"]),
    ("校园趣事", "食堂阿姨已经记住我不要香菜了", "连续两周在同一个窗口吃面，今天还没开口阿姨就问：还是不要香菜？校园归属感有时候不是大事件，是这种很日常的细节。", ["canteen_food"]),
    ("失物招领", "学生中心二楼捡到一只黑色耳机盒", "下午三点左右在学生中心二楼靠窗位置捡到，没有耳机本体，盒子背面有一道划痕。我交给服务台了，失主可以去问。", ["student_center"]),
    ("恋爱交友", "想找一个周三固定自习搭子", "本人计算机学院，周三晚上一般在图书馆四楼写作业。希望找个能互相提醒别刷短视频的搭子，不要求同专业，但希望真的能坐下来学。", ["study_table", "library_study"]),
    ("社团活动", "羽毛球社周四晚上缺两个人双打", "场地在体育馆 3 号场，水平大概是能稳定发球但还会跑丢点位。新手也欢迎，主要想打得开心，不卷。", ["badminton"]),
    ("课程学习", "学术写作课引用格式到底按哪个版本？", "老师课上提到 APA，但小组里有人用 GB/T。因为最后要交完整论文，我担心格式不统一会被扣分。有没有上过叶老师课的同学说一下最终要求？", ["library_study", "books_table"]),
    ("打听求助", "实验楼 A 区晚上空调会自动关吗？", "我们今晚可能要调嵌入式项目到十点以后，怕实验室后半段太闷。之前只待到九点半，没遇到自动关空调。有人知道具体规则吗？", ["lab_equipment"]),
    ("吐槽建议", "课程评价页的热评真的挺有用", "这学期选课前看了好几门课的热评，比只看平均分更有参考价值。希望大家评价时多写一点具体信息，比如作业频率、课堂节奏、考试方式，不要只写“还行”。", ["books_table", "library_study"]),
    ("校园趣事", "早八路上看见有人边走边背单词", "从宿舍到教学楼一路听见他小声念单词，走到楼下还回头看了一眼太阳。那一刻我突然觉得，大家都在用自己的方式硬撑周一。", ["campus_walk"]),
    ("二手闲置", "求一本《软件工程》教材，不介意旧版", "下周要开始小组项目，想买一本纸质书方便标注。二手即可，只要页码完整。价格按成色来，图书馆附近交易。", ["bookstore", "books_table"]),
    ("课程学习", "机器学习实践项目组队，还差一个会写报告的同学", "我们这组目前两个人偏代码，一个人偏数据清洗，还缺能把实验过程讲清楚的人。题目暂定校园二手交易推荐，不要求很强算法，但希望按时沟通。", ["computer_lab", "presentation"]),
    ("社团活动", "话剧社开放排练可以旁听", "周三晚上在大学生活动中心小剧场，主要是毕业季短剧排练。可以旁听，但请不要中途开闪光灯拍照。对表演或舞台调度感兴趣的同学欢迎来。", ["concert", "club_activity"]),
    ("打听求助", "北门附近哪里能修自行车刹车？", "车子刹车线松了，自己拧了一下感觉更奇怪。北门或南门有没有靠谱一点的小店？最好能当天修好，明天还要骑去实验楼。", ["campus_walk"]),
    ("校园趣事", "今天的云像极了没提交的作业", "下午从操场回宿舍，抬头看到一大片云压在实验楼上，突然想到自己还没提交的操作系统报告。美是挺美的，压力也是真的。", ["sports_field", "rainy_campus"]),
    ("课程学习", "视觉传达基础第一次海报作业互评", "我发现大家对“简洁”的理解差别很大，有人一张图一个字也很完整，有人信息很多但层次清楚。互评比老师点评更直接，也更能看出问题。", ["club_activity", "presentation"]),
    ("失物招领", "图书馆四楼拾到一张校园卡", "卡面姓名我就不公开了，学院是外国语学院。已经放到一楼服务台，失主带证件去取。", ["library_study"]),
    ("吐槽建议", "建议课程详情页显示最近更新时间", "课程评价多了以后，有些很早的评价和现在授课方式不一定一致。如果能看到最近评价集中在哪个时间段，选课时会更有判断。", ["computer_lab"]),
]


COMMENT_BANK = [
    "这个信息太及时了，我刚好也在查。",
    "我上周试过，最好提前十分钟过去。",
    "补充一下，值班老师一般会问用途。",
    "同感，最近这个问题出现得挺频繁。",
    "谢谢整理，已经收藏。",
    "如果有后续可以再更新一下吗？",
    "我问了班委，说法和你这个差不多。",
    "长帖很有用，比群里零散消息清楚。",
    "这个场景太真实了，已经代入。",
    "我也遇到过，后来是去服务台解决的。",
]


REPLY_BANK = [
    "收到，我晚点去确认一下。",
    "谢谢，我把这个也补到帖子里。",
    "这个提醒很关键，差点忽略。",
    "我刚试过，确实可以。",
    "哈哈哈这句太真实了。",
]


CORE_REVIEW_BANK = [
    "这门课的信息量不小，但老师会把重点讲得比较清楚。只要平时跟着做，期末不会太慌。",
    "作业量中等偏上，小组任务需要提前分工。比较适合愿意持续投入的同学。",
    "课堂互动比想象中多，老师会点人回答问题，但氛围还算友好。",
    "实验和理论联系比较紧，前几周如果环境没配好，后面会很痛苦。",
    "考试不算偏，更多是考理解和应用。建议平时把例题和作业都整理一遍。",
    "给分比较透明，平时分、展示和期末都有明确标准。",
    "如果只是想轻松拿分不太推荐，但认真学会收获不少。",
    "老师会给补充材料，内容多但很实用，适合想深入一点的同学。",
]


SHORT_RATING_BANK = [
    "评分记录：课堂节奏基本稳定。",
    "评分记录：作业量可以接受。",
    "评分记录：考试范围比较明确。",
    "评分记录：适合认真跟课。",
    "评分记录：小组任务需要沟通。",
    "评分记录：老师答疑比较及时。",
    "评分记录：平时分不要忽略。",
    "评分记录：内容有一定挑战。",
]


CHAT_SNIPPETS = [
    ("你到图书馆了吗？四楼人已经很多了。", None),
    ("到了，靠窗还有两个座，我先占一下。", "library_study"),
    ("数据库实验那个外键问题我解决了，等会儿发你截图。", "computer_lab"),
    ("太好了，我昨天卡到快一点。", None),
    ("今晚食堂二楼人少，吃完再去实验楼？", "canteen_food"),
    ("可以，我还要顺路去打印店拿材料。", None),
    ("周五外拍你带三脚架吗？我手机夜景不太稳。", "night_campus"),
    ("带，一个轻的，应该够用。", None),
    ("羽毛球场地约到了，周四晚上七点。", "badminton"),
    ("收到，我带球。", None),
    ("下雨了，记得带伞，二教门口伞架又满了。", "rainy_campus"),
    ("救命，已经在路上了。", None),
]


ACTIVITY_TEXTS = [
    ("今天在图书馆靠窗坐了一下午，终于把数据库实验文档补齐了。", ["library_study", "books_table"]),
    ("南门晚风和烤冷面一起出现的时候，DDL 好像也没那么吓人。", ["canteen_food"]),
    ("摄影社夜景外拍，手机模式也能拍出一点氛围。", ["night_campus", "club_activity"]),
    ("早八路上的人都很安静，只有校车进站的声音特别明显。", ["campus_bus", "campus_walk"]),
    ("实验楼灯亮到很晚，大家都在和自己的项目较劲。", ["lab_equipment", "computer_lab"]),
    ("雨天教学楼门口真的需要更大的伞架。", ["rainy_campus", "campus_steps"]),
    ("体育课双打终于能连续多拍了，快乐。", ["badminton"]),
    ("小组展示前最后一次彩排，希望明天设备别掉链子。", ["presentation"]),
    ("学生中心二楼下午很适合讨论项目，白噪音刚刚好。", ["student_center"]),
]


def make_user(username: str, nickname: str, password: str, role: str, bio: str, cover_key: str, theme: str, assets: AssetLibrary) -> User:
    email = "3314926317@qq.com" if username == "admin" else f"{username}@campus-bridge.local"
    user = User(
        username=username,
        email=email,
        nickname=nickname,
        role=role,
        bio=bio,
        avatar=f"https://api.dicebear.com/10.x/thumbs/svg?seed=campusbridge-{username}-{nickname}",
        cover_image=assets.rel(cover_key),
        theme_preference=theme,
        default_activity_visibility="friends" if username in {"user02", "user05", "user11"} else "public",
        created_at=now() - timedelta(days=RNG.randint(35, 760), hours=RNG.randint(0, 23)),
    )
    user.set_password(password)
    return user


def add_exp(user: User, points: int, action: str, description: str, created_at: datetime) -> None:
    user.experience = (user.experience or 0) + points
    db.session.add(ExperienceLog(user=user, points=points, action=action, description=description, created_at=created_at))


def seed_experience(users: list[User], core_users: list[User]) -> list[int]:
    targets = benford_numbers(len(users), 35, 8800)
    RNG.shuffle(targets)
    for user, target in zip(users, targets):
        user.experience = 0
        actions = [
            ("daily_login", 5, "每日首次登录"),
            ("post_create", 15, "发布帖子"),
            ("comment_create", 6, "发表评论"),
            ("course_review", 10, "课程评价"),
            ("activity_create", 8, "发布动态"),
            ("like_given", 2, "参与点赞"),
        ]
        if user not in core_users:
            actions = [
                ("daily_login", 5, "每日首次登录"),
                ("course_review", 10, "课程评分"),
                ("like_given", 2, "参与点赞"),
            ]
        log_count = RNG.randint(10, 18) if user in core_users else RNG.randint(5, 10)
        points_series = split_points(target, log_count)
        cursor = now() - timedelta(days=120)
        for points in points_series:
            action, max_points, desc = RNG.choice(actions)
            add_exp(user, points, action, desc, cursor + timedelta(days=RNG.randint(0, 118), hours=RNG.randint(0, 23)))
    return targets


def split_points(total: int, count: int) -> list[int]:
    count = max(1, min(count, total))
    if count == 1:
        return [total]
    cuts = sorted(RNG.sample(range(1, total), count - 1))
    values = [cuts[0], *[cuts[index] - cuts[index - 1] for index in range(1, len(cuts))], total - cuts[-1]]
    RNG.shuffle(values)
    return values


def add_friendship(user_a: User, user_b: User, created_at: datetime) -> None:
    if user_a.id == user_b.id:
        return
    db.session.add(Friendship(user=user_a, friend=user_b, created_at=created_at))
    db.session.add(Friendship(user=user_b, friend=user_a, created_at=created_at))


def unique_sample(users: list[User], count: int, exclude_ids: set[int] | None = None) -> list[User]:
    exclude_ids = exclude_ids or set()
    pool = [user for user in users if user.id not in exclude_ids]
    if count >= len(pool):
        RNG.shuffle(pool)
        return pool
    return RNG.sample(pool, count)


def add_post_like(post: Post, user: User, created_at: datetime, seen: set[tuple[int, int]]) -> bool:
    key = (post.id, user.id)
    if key in seen or post.author_id == user.id:
        return False
    seen.add(key)
    db.session.add(PostLike(post=post, user=user, created_at=created_at))
    return True


def add_comment_like(comment: PostComment, user: User, created_at: datetime, seen: set[tuple[int, int]]) -> bool:
    key = (comment.id, user.id)
    if key in seen or comment.author_id == user.id:
        return False
    seen.add(key)
    db.session.add(PostCommentLike(comment=comment, user=user, created_at=created_at))
    return True


def add_activity_like(activity: PersonalActivity, user: User, created_at: datetime, seen: set[tuple[int, int]]) -> bool:
    key = (activity.id, user.id)
    if key in seen or activity.author_id == user.id:
        return False
    seen.add(key)
    db.session.add(PersonalActivityLike(activity=activity, user=user, created_at=created_at))
    return True


def add_review_like(review: CourseReview, user: User, created_at: datetime, seen: set[tuple[int, int]]) -> bool:
    key = (review.id, user.id)
    if key in seen or review.user_id == user.id:
        return False
    seen.add(key)
    db.session.add(CourseReviewLike(review=review, user=user, created_at=created_at))
    return True


def make_score(course_index: int, reviewer_index: int) -> int:
    base = [9, 8, 8, 7, 9, 6, 8, 7, 8, 9, 7, 8][course_index % 12]
    score = base + RNG.choice([-2, -1, 0, 0, 1, 1])
    if reviewer_index % 17 == 0:
        score -= 2
    return max(3, min(10, score))


def reset_and_seed(refresh_assets: bool = False) -> dict[str, object]:
    app = create_app()
    with app.app_context():
        assets = AssetLibrary(app)
        assets.prepare(refresh=refresh_assets)

        db.drop_all()
        db.create_all()

        categories: dict[str, PostCategory] = {}
        for sort_order, (name, description, icon, color) in enumerate(CATEGORY_DATA, start=1):
            category = PostCategory(name=name, description=description, icon=icon, color=color, sort_order=sort_order)
            db.session.add(category)
            categories[name] = category

        core_users: list[User] = []
        for profile in CORE_USERS:
            user = make_user(*profile, assets)
            db.session.add(user)
            core_users.append(user)

        background_users: list[User] = []
        adjectives = ["安静", "认真", "赶课", "背书", "路过", "刷题", "占座", "听讲", "晚归", "早起", "复习", "散步"]
        nouns = ["同学", "选手", "观察员", "读者", "搭子", "记录员", "夜猫", "小组员", "讲义", "书签", "水杯", "便签"]
        for index in range(16, 16 + BACKGROUND_USER_COUNT):
            nickname = f"{RNG.choice(adjectives)}{RNG.choice(nouns)}{index:03d}"
            username = f"user{index:03d}"
            user = make_user(
                username,
                nickname,
                CORE_PASSWORD,
                "user",
                "主要浏览帖子、点赞和给课程打分。",
                RNG.choice(["campus_walk", "library_study", "study_table", "student_center"]),
                RNG.choice(["light", "light", "dark"]),
                assets,
            )
            db.session.add(user)
            background_users.append(user)

        db.session.flush()
        all_users = core_users + background_users
        normal_users = [user for user in all_users if not user.is_admin]

        courses: list[Course] = []
        for index, (name, teacher, department, semester, description, image_key) in enumerate(COURSE_DATA):
            course = Course(
                name=name,
                teacher=teacher,
                department=department,
                semester=semester,
                description=description,
                image_path=assets.rel(image_key),
                image_source=assets.assets[image_key].source_url,
                created_at=now() - timedelta(days=180 - index * 3),
            )
            db.session.add(course)
            courses.append(course)

        db.session.flush()
        seed_experience(all_users, core_users)

        # Friend graph for the 15 rich users and admin.
        for index, user in enumerate(core_users[1:], start=1):
            add_friendship(core_users[0], user, now() - timedelta(days=60 - index))
        friend_pairs = [
            (1, 2),
            (1, 3),
            (2, 4),
            (3, 5),
            (4, 6),
            (5, 7),
            (6, 8),
            (7, 9),
            (8, 10),
            (9, 11),
            (10, 12),
            (11, 13),
            (12, 14),
            (13, 15),
            (2, 7),
            (5, 12),
            (8, 14),
        ]
        for a, b in friend_pairs:
            add_friendship(core_users[a], core_users[b], now() - timedelta(days=RNG.randint(10, 90)))

        db.session.flush()

        posts: list[Post] = []
        for index, (category_name, title, content, image_keys) in enumerate(POST_BLUEPRINTS):
            author = core_users[1 + index % 15]
            created = now() - timedelta(days=30 - index // 2, hours=RNG.randint(0, 20), minutes=RNG.randint(0, 55))
            post = Post(
                category=categories[category_name],
                author=author,
                title=title,
                content=content,
                created_at=created,
                updated_at=created + timedelta(minutes=RNG.randint(5, 120)),
            )
            db.session.add(post)
            posts.append(post)
            for key in image_keys[:3]:
                db.session.add(PostImage(post=post, image_path=assets.rel(key), created_at=created + timedelta(minutes=1)))

        db.session.flush()

        post_comments: list[PostComment] = []
        for index, post in enumerate(posts):
            comment_count = RNG.randint(2, 8)
            commenters = unique_sample(core_users[1:], comment_count, {post.author_id})
            for c_index, commenter in enumerate(commenters):
                comment = PostComment(
                    post=post,
                    author=commenter,
                    content=COMMENT_BANK[(index + c_index) % len(COMMENT_BANK)],
                    created_at=post.created_at + timedelta(minutes=18 + c_index * RNG.randint(9, 25)),
                )
                db.session.add(comment)
                post_comments.append(comment)
                if c_index in {0, 2}:
                    replier = core_users[1 + (index + c_index + 4) % 15]
                    if replier.id != commenter.id and replier.id != post.author_id:
                        reply = PostComment(
                            post=post,
                            author=replier,
                            parent=comment,
                            reply_to=comment,
                            content=REPLY_BANK[(index + c_index) % len(REPLY_BANK)],
                            created_at=comment.created_at + timedelta(minutes=RNG.randint(8, 35)),
                        )
                        db.session.add(reply)
                        post_comments.append(reply)

        db.session.flush()

        post_like_seen: set[tuple[int, int]] = set()
        post_like_targets = benford_numbers(len(posts), 7, 260)
        for post, target in zip(posts, post_like_targets):
            likers = unique_sample(all_users, target, {post.author_id})
            for offset, user in enumerate(likers):
                add_post_like(post, user, post.created_at + timedelta(hours=1, minutes=offset), post_like_seen)

        comment_like_seen: set[tuple[int, int]] = set()
        for index, comment in enumerate(post_comments):
            target = RNG.randint(1, 26) if index % 3 else RNG.randint(8, 60)
            for offset, user in enumerate(unique_sample(all_users, target, {comment.author_id})):
                add_comment_like(comment, user, comment.created_at + timedelta(minutes=offset + 3), comment_like_seen)

        activities: list[PersonalActivity] = []
        for user_index, user in enumerate(core_users):
            repeats = 2 if user.is_admin else 3
            for offset in range(repeats):
                text, image_keys = ACTIVITY_TEXTS[(user_index + offset) % len(ACTIVITY_TEXTS)]
                visibility = user.default_activity_visibility if offset == 1 else "public"
                if user.is_admin:
                    text = ["后台巡检完成，今天重点看课程管理和互动通知。", "把几条课程图片来源补齐了，方便大家选课时识别。"][offset]
                    visibility = "public"
                created = now() - timedelta(days=18 - user_index, hours=offset * 4 + RNG.randint(0, 3))
                activity = PersonalActivity(author=user, content=text, visibility=visibility, created_at=created)
                db.session.add(activity)
                activities.append(activity)
                for key in image_keys[:3]:
                    db.session.add(PersonalActivityImage(activity=activity, image_path=assets.rel(key), created_at=created + timedelta(minutes=2)))

        db.session.flush()

        activity_like_seen: set[tuple[int, int]] = set()
        activity_like_targets = benford_numbers(len(activities), 3, 210)
        for activity, target in zip(activities, activity_like_targets):
            for offset, user in enumerate(unique_sample(all_users, target, {activity.author_id})):
                add_activity_like(activity, user, activity.created_at + timedelta(minutes=offset + 6), activity_like_seen)
            for c_index, commenter in enumerate(unique_sample(core_users[1:], RNG.randint(1, 4), {activity.author_id})):
                comment = PersonalActivityComment(
                    activity=activity,
                    author=commenter,
                    content=COMMENT_BANK[(activity.id + c_index) % len(COMMENT_BANK)],
                    created_at=activity.created_at + timedelta(minutes=24 + c_index * 13),
                )
                db.session.add(comment)
                if c_index == 0:
                    replier = core_users[1 + (activity.id + 5) % 15]
                    if replier.id != commenter.id and replier.id != activity.author_id:
                        db.session.add(
                            PersonalActivityComment(
                                activity=activity,
                                author=replier,
                                parent=comment,
                                reply_to=comment,
                                content="确实，这个场景太熟悉了。",
                                created_at=comment.created_at + timedelta(minutes=17),
                            )
                        )

        # Course reviews: rich users write natural comments; background users mostly rate.
        course_review_targets = benford_numbers(len(courses), 24, 240)
        all_reviews: list[CourseReview] = []
        for c_index, (course, target) in enumerate(zip(courses, course_review_targets)):
            core_reviewers = unique_sample(core_users[1:], min(12, target), set())
            reviewers = list(core_reviewers)
            if target > len(reviewers):
                reviewers.extend(unique_sample(background_users, target - len(reviewers), {user.id for user in reviewers}))
            for r_index, reviewer in enumerate(reviewers[:target]):
                created = now() - timedelta(days=RNG.randint(1, 90), hours=RNG.randint(0, 23))
                rich = reviewer in core_users
                review = CourseReview(
                    course=course,
                    author=reviewer,
                    score=make_score(c_index, r_index),
                    content=(CORE_REVIEW_BANK[(c_index + r_index) % len(CORE_REVIEW_BANK)] if rich else SHORT_RATING_BANK[(c_index + r_index) % len(SHORT_RATING_BANK)]),
                    created_at=created,
                    updated_at=created + timedelta(minutes=RNG.randint(0, 80)),
                )
                db.session.add(review)
                all_reviews.append(review)

        db.session.flush()

        rich_reviews = [review for review in all_reviews if review.author in core_users]
        review_like_seen: set[tuple[int, int]] = set()
        for index, review in enumerate(rich_reviews):
            target = benford_numbers(1, 1, 120)[0] if index < 80 else RNG.randint(1, 16)
            for offset, user in enumerate(unique_sample(all_users, target, {review.user_id})):
                add_review_like(review, user, review.created_at + timedelta(minutes=offset + 10), review_like_seen)
            if index < 75:
                parent_reply = CourseReviewReply(
                    review=review,
                    author=core_users[1 + (index + 3) % 15],
                    content=REPLY_BANK[index % len(REPLY_BANK)],
                    created_at=review.created_at + timedelta(hours=3, minutes=index % 12),
                )
                db.session.add(parent_reply)
                if index % 3 == 0:
                    db.session.add(
                        CourseReviewReply(
                            review=review,
                            author=core_users[1 + (index + 6) % 15],
                            parent=parent_reply,
                            reply_to=parent_reply,
                            content="我也想问这个，尤其是期末项目比例。",
                            created_at=parent_reply.created_at + timedelta(minutes=22),
                        )
                    )

        db.session.flush()
        reply_like_seen: set[tuple[int, int]] = set()
        for index, reply in enumerate(CourseReviewReply.query.all()):
            for user in unique_sample(all_users, RNG.randint(1, 36), {reply.author_id}):
                key = (reply.id, user.id)
                if key not in reply_like_seen:
                    reply_like_seen.add(key)
                    db.session.add(CourseReviewReplyLike(reply=reply, user=user, created_at=reply.created_at + timedelta(minutes=8)))

        # Chat records with image messages between rich users.
        friend_rows = Friendship.query.filter(Friendship.user_id < Friendship.friend_id, Friendship.is_deleted.is_(False)).all()
        for pair_index, friendship in enumerate(friend_rows[:34]):
            user_a = friendship.user
            user_b = friendship.friend
            start = now() - timedelta(days=RNG.randint(1, 25), hours=RNG.randint(0, 10))
            snippets = CHAT_SNIPPETS[pair_index % len(CHAT_SNIPPETS) :] + CHAT_SNIPPETS[: pair_index % len(CHAT_SNIPPETS)]
            for msg_index in range(RNG.randint(4, 10)):
                sender, receiver = (user_a, user_b) if msg_index % 2 == 0 else (user_b, user_a)
                content, image_key = snippets[msg_index % len(snippets)]
                image_path = assets.rel(image_key) if image_key and msg_index % 3 == 1 else None
                db.session.add(
                    ChatMessage(
                        sender=sender,
                        receiver=receiver,
                        content=content,
                        image_path=image_path,
                        message_type="mixed" if image_path and content else "image" if image_path else "text",
                        is_read=RNG.choice([True, True, True, False]),
                        created_at=start + timedelta(minutes=msg_index * RNG.randint(3, 18)),
                    )
                )

        # Friend requests and notifications.
        for index in range(8):
            sender = core_users[1 + (index + 7) % 15]
            receiver = core_users[1 + index % 15]
            db.session.add(
                FriendRequest(
                    sender=sender,
                    receiver=receiver,
                    status="pending" if index % 3 else "accepted",
                    message=["看到你也在写课程项目，想交流一下。", "同在图书馆自习，方便加个好友吗？", "想问一下你发的帖子细节。"][index % 3],
                    created_at=now() - timedelta(days=index + 2),
                    handled_at=None if index % 3 else now() - timedelta(days=index + 1),
                )
            )

        for index, user in enumerate(core_users):
            db.session.add(Notification(user=user, type="system", title="欢迎使用 Campus Bridge", content="你的校园记录已经同步完成。", target_type="profile", target_id=user.id, is_read=index % 2 == 0, created_at=now() - timedelta(days=10, minutes=index)))
        for index, post in enumerate(posts[:20]):
            db.session.add(Notification(user=post.author, type="comment", title="有人评论了你的帖子", content=post.title, target_type="post", target_id=post.id, is_read=index % 4 == 0, created_at=post.created_at + timedelta(hours=2)))
        for index, review in enumerate(rich_reviews[:24]):
            db.session.add(Notification(user=review.author, type="course_like", title="你的课程评价收到了点赞", content=review.course.name, target_type="course", target_id=review.course_id, is_read=index % 5 == 0, created_at=review.created_at + timedelta(hours=4)))

        admin = core_users[0]
        for index, post in enumerate(posts[::7]):
            db.session.add(
                Report(
                    reporter=core_users[1 + (index + 3) % 15],
                    reported_user=post.author,
                    target_type="post",
                    target_id=post.id,
                    reason=RNG.choice(["不当内容", "广告引流", "其他"]),
                    description="演示数据：这条举报用于后台审核流程展示。",
                    status=RNG.choice(["pending", "resolved", "rejected"]),
                    admin=admin if index % 2 == 0 else None,
                    admin_note="已核实，作为演示记录保留。" if index % 2 == 0 else "",
                    created_at=post.created_at + timedelta(hours=5),
                    handled_at=post.created_at + timedelta(hours=8) if index % 2 == 0 else None,
                )
            )

        for index, course in enumerate(courses[:12]):
            db.session.add(AdminLog(admin=admin, action="update_course", target_type="course", target_id=course.id, detail=f"更新课程图片和课程信息：{course.name}", created_at=now() - timedelta(days=20 - index)))

        db.session.commit()

        stats = collect_stats(post_like_targets, course_review_targets, activity_like_targets)
        write_report(stats, assets)
        return stats


def collect_stats(post_like_targets: list[int], course_review_targets: list[int], activity_like_targets: list[int]) -> dict[str, object]:
    table_counts = {
        "users": User.query.count(),
        "core_users_including_admin": len(CORE_USERS),
        "background_rating_users": BACKGROUND_USER_COUNT,
        "courses": Course.query.count(),
        "course_reviews": CourseReview.query.count(),
        "course_review_likes": CourseReviewLike.query.count(),
        "course_review_replies": CourseReviewReply.query.count(),
        "posts": Post.query.count(),
        "post_images": PostImage.query.count(),
        "post_comments": PostComment.query.count(),
        "post_likes": PostLike.query.count(),
        "activities": PersonalActivity.query.count(),
        "activity_images": PersonalActivityImage.query.count(),
        "activity_comments": PersonalActivityComment.query.count(),
        "activity_likes": PersonalActivityLike.query.count(),
        "friendships": Friendship.query.count(),
        "friend_requests": FriendRequest.query.count(),
        "chat_messages": ChatMessage.query.count(),
        "chat_image_messages": ChatMessage.query.filter(ChatMessage.image_path.isnot(None)).count(),
        "notifications": Notification.query.count(),
        "experience_logs": ExperienceLog.query.count(),
        "reports": Report.query.count(),
        "admin_logs": AdminLog.query.count(),
    }
    actual_post_like_counts = [post.like_count for post in Post.query.all() if post.like_count]
    actual_course_review_counts = [course.review_count for course in Course.query.all() if course.review_count]
    actual_activity_like_counts = [activity.like_count for activity in PersonalActivity.query.all() if activity.like_count]
    experience_values = [user.experience for user in User.query.all() if user.experience]
    return {
        "tables": table_counts,
        "benford": {
            "target_post_likes": benford_summary(post_like_targets),
            "actual_post_likes": benford_summary(actual_post_like_counts),
            "target_course_reviews": benford_summary(course_review_targets),
            "actual_course_reviews": benford_summary(actual_course_review_counts),
            "target_activity_likes": benford_summary(activity_like_targets),
            "actual_activity_likes": benford_summary(actual_activity_like_counts),
            "user_experience": benford_summary(experience_values),
        },
    }


def write_report(stats: dict[str, object], assets: AssetLibrary) -> None:
    lines = [
        "# CampusBridge Realistic Seed Data",
        "",
        f"Generated at: {now().isoformat()}",
        "",
        "## Counts",
        "",
    ]
    for key, value in stats["tables"].items():
        lines.append(f"- {key}: {value}")
    lines.extend(["", "## Benford First-Digit Checks", ""])
    for label, summary in stats["benford"].items():
        values = ", ".join(f"{digit}:{count}" for digit, count in summary.items())
        lines.append(f"- {label}: {values}")
    lines.extend(["", "## Downloaded/Fallback Images", ""])
    for asset in sorted(assets.assets.values(), key=lambda item: item.key):
        lines.append(f"- `{asset.rel_path}`: {asset.title} ({asset.license_name}) - {asset.source_url}")
    REPORT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset and seed Campus Bridge with realistic campus usage records.")
    parser.add_argument("--refresh-assets", action="store_true", help="Download fresh Wikimedia Commons images even if cached seed images exist.")
    args = parser.parse_args()
    stats = reset_and_seed(refresh_assets=args.refresh_assets)
    print("Campus Bridge realistic seed completed.")
    for key, value in stats["tables"].items():
        print(f"{key}: {value}")
    print("Benford summaries:")
    for label, summary in stats["benford"].items():
        print(label, summary)
    print(f"Report written to {REPORT_PATH}")


if __name__ == "__main__":
    main()
