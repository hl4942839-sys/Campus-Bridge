# Asset Credits

## 2026-06 UEFA Champions League badge assets

The profile collection badges use the 36 clubs from the 2025-26 UEFA Champions League league phase. Badge images were downloaded from each club's Wikipedia/Wikimedia image metadata and stored locally under `app/static/assets/badges/ucl/` and `frontend/public/static/assets/badges/ucl/`. Per-club source pages, image URLs, hashes, and file sizes are recorded in `app/static/assets/badges/ucl/badges.json`.

## 2026-06 auth motion refresh assets

The authentication redesign uses local auth-specific copies of previously sourced real campus photos. Files are mirrored under `app/static/assets/photos/auth/` and `frontend/public/static/assets/photos/auth/`.

- `auth/campus-bridge-welcome.jpg`: copied from `campus/campus-archway-students.jpg`, "Students walking through a university campus archway" by Brelyn Bashrum, Unsplash, `https://unsplash.com/photos/students-walking-through-a-university-campus-archway-MUiv880yORo`.
- `auth/campus-library-register.jpg`: copied from `courses/courses-library-suzzallo.jpg`, "Students study in a beautiful, large library." by Zoshua Colah, Unsplash, `https://unsplash.com/photos/students-study-in-a-beautiful-large-library-Ma7aOy5mMp0`.

## 2026-06 visual refresh assets

All images below were downloaded from Unsplash and stored locally under `app/static/assets/photos/`.

- `forum/forum-bulletin-board.jpg`: "Bulletin board filled with various posters and flyers." by Zoshua Colah, Unsplash, `https://unsplash.com/photos/bulletin-board-filled-with-various-posters-and-flyers-X5-CZC5gegw`.
- `campus/campus-archway-students.jpg`: "Students walking through a university campus archway" by Brelyn Bashrum, Unsplash, `https://unsplash.com/photos/students-walking-through-a-university-campus-archway-MUiv880yORo`.
- `courses/courses-library-suzzallo.jpg`: "Students study in a beautiful, large library." by Zoshua Colah, Unsplash, `https://unsplash.com/photos/students-study-in-a-beautiful-large-library-Ma7aOy5mMp0`.
- `campus/campus-tree-walk.jpg`: "Students walk by a campus building under a tree." by Zoshua Colah, Unsplash, `https://unsplash.com/photos/students-walk-by-a-campus-building-under-a-tree-kaZHJj-DhC4`.
- `profile/profile-campus-steps.jpg`: "People walking up steps of a university campus building." by Jeremy Huang, Unsplash, `https://unsplash.com/photos/people-walking-up-steps-of-a-university-campus-building-_LNcnvSwCPo`.
- `chat/chat-campus-building.jpg`: "People walking near Paccar Hall University of Washington during daytime" by Wonderlane, Unsplash, `https://unsplash.com/photos/people-walking-near-paccar-hall-university-of-washington-during-daytime-6zlgM-GUd6I`.
- `detail/campus-student-center.jpg`: campus study table photo by Jaykumar Bherwani, Unsplash, `https://unsplash.com/photos/Dg8WzlOE1as` (download filename: `jaykumar-bherwani-Dg8WzlOE1as-unsplash.jpg`).
- `admin/admin-statistics-banner.jpg`: "Desk with calculator, charts and pencil" by CHT GSML, Unsplash, `https://unsplash.com/photos/desk-with-calculator-charts-and-pencil-dspKrJYp644`.

本项目使用外部公开图片作为课程演示素材，并通过 CSS 进行稳定比例裁切。

- 登录页校园学生图：Pexels，college students in a university campus。
- 注册页图书馆学习图：Pexels，students studying inside the library。
- 课程评价页图书馆图：Pexels，library high angle photo。
- 个人主页封面图：Pexels，college student holding a book。
- 预设头像：DiceBear 10.x thumbs SVG，按演示用户名生成。
- 黄豆表情包：项目内自绘 SVG，位于 `app/static/assets/emojis/yellowbean/`，仅用于课程演示。
- 图标：Bootstrap Icons。

课程提交前如需离线演示，可将这些图片下载到 `app/static/assets/photos/` 并把 CSS 中的 URL 改为本地路径。

## 2026-06 course textbook and subject images

课程评价页新增课程识别图片。图片通过联网检索 Wikimedia Commons 公开素材获取，优先使用真实教材/书籍/课程相关照片；其中已成功下载的素材同时保存在 `app/static/assets/photos/courses/textbooks/` 与 `frontend/public/static/assets/photos/courses/textbooks/`，其余保留为带来源记录的远程公开图片，管理员可在后台上传本地图片替换。

- `web-backend-programming.jpg`: "1983 Programming manual occam by INMOS Limited", Aclassifier, Wikimedia Commons, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:1983_Programming_manual_occam_by_INMOS_Limited.jpg`.
- `database-system-data-model.jpg`: "Salesforce Product and Price Book Data Model", Softbuilder, Wikimedia Commons, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Salesforce_Product_and_Price_Book_Data_Model.jpg`.
- 高等数学 A 默认图："Elements of the Differential and Integral Calculus", William Anthony Granville, Wikimedia Commons, Public domain, `https://commons.wikimedia.org/wiki/File:Elements_of_the_Differential_and_Integral_Calculus_-_Granville_-_Revised.djvu`.
- 大学英语读写默认图："English textbook", Penarc, Wikimedia Commons, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:English_textbook.jpg`.
- 数据结构默认图："The Art of Computer Programming cover", Addison-Wesley, Wikimedia Commons, Public domain, `https://commons.wikimedia.org/wiki/File:ArtOfComputerProgramming.jpg`.
- 中国近现代史纲要默认图："Four textbooks of party history learning and education", Kcx36, Wikimedia Commons, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Four_textbooks_of_party_history_learning_and_education.jpg`.
- 概率论与数理统计默认图："High School Probability and Statistics Cover", CK-12 Foundation, Wikimedia Commons, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:High_School_Probability_and_Statistics_Cover.jpg`.
- 软件工程默认图："Effective software testing", Cathy427, Wikimedia Commons, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:Effective_software_testing.jpg`.
- 体育羽毛球默认图："A little birdie told me, let's play Badminton", Kate Ter Haar, Wikimedia Commons, CC BY 2.0, `https://commons.wikimedia.org/wiki/File:A_little_birdie_told_me,_let%27s_play_Badminton_-_Flickr_-_katerha.jpg`.
- 创新创业基础默认图："How to start great startup", Open Reader, Wikimedia Commons, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:How_to_start_great_startup.jpg`.
- 计算机网络默认图："Cat 7 Network Cable Markings", Phiarc, Wikimedia Commons, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Cat_7_Network_Cable_Markings.jpg`.
- 心理健康教育默认图："Human conduct; a textbook in general philosophy and applied psychology", Charles C. Peters, Wikimedia Commons, No restrictions, `https://commons.wikimedia.org/wiki/File:Human_conduct;_a_textbook_in_general_philosophy_and_applied_psychology_for_students_in_high_schools_(1918)_(14765768675).jpg`.

## 2026-06 realistic seed campus assets

The realistic demo seed downloaded these campus-scene images from Wikimedia Commons when available. Files are stored under `app/static/assets/photos/seed/` and mirrored to `frontend/public/static/assets/photos/seed/`.

- `assets/photos/seed/badminton.jpg`: File:Students amenities centre from inside.jpg, MNYash, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Students_amenities_centre_from_inside.jpg`.
- `assets/photos/seed/books-table.jpg`: File:Stack of books on table.jpg, Leon Brooks, Public domain, `https://commons.wikimedia.org/wiki/File:Stack_of_books_on_table.jpg`.
- `assets/photos/seed/bookstore.jpg`: File:Books on a shelf 2.jpg, MarkBuckawicki, CC0, `https://commons.wikimedia.org/wiki/File:Books_on_a_shelf_2.jpg`.
- `assets/photos/seed/bulletin-board.jpg`: File:University of Washington Bothell - Campus Farm bulletin board.jpg, Joe Mabel, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:University_of_Washington_Bothell_-_Campus_Farm_bulletin_board.jpg`.
- `assets/photos/seed/cafeteria.jpg`: File:Huazhong University of Science and Technology - eastern zone - cafeteria and student services center - P1040921.JPG, User:Vmenkov, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:Huazhong_University_of_Science_and_Technology_-_eastern_zone_-_cafeteria_and_student_services_center_-_P1040921.JPG`.
- `assets/photos/seed/campus-bus.jpg`: File:Pázmány Péter Catholic University, Student home. - Esztergom.jpg, Globetrotter19, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:P%C3%A1zm%C3%A1ny_P%C3%A9ter_Catholic_University,_Student_home._-_Esztergom.jpg`.
- `assets/photos/seed/campus-steps.jpg`: File:Students and probably staff posed on the steps of the Territorial University main building entrance, Seattle, probably 1885 (WARNER 273).jpg, Unknown photographerUnknown photographer, Public domain, `https://commons.wikimedia.org/wiki/File:Students_and_probably_staff_posed_on_the_steps_of_the_Territorial_University_main_building_entrance,_Seattle,_probably_1885_(WARNER_273).jpg`.
- `assets/photos/seed/campus-walk.jpg`: File:Students walking through UNC campus.jpg, Dennis Ludlow - Sharkshock, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Students_walking_through_UNC_campus.jpg`.
- `assets/photos/seed/canteen-food.jpg`: File:Hacettepe School Cafeteria Tray 3.png, Themedick, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Hacettepe_School_Cafeteria_Tray_3.png`.
- `assets/photos/seed/classroom.jpg`: File:Students in a university classroom in Tennessee 05.jpg, Harrison Keely, CC BY 4.0, `https://commons.wikimedia.org/wiki/File:Students_in_a_university_classroom_in_Tennessee_05.jpg`.
- `assets/photos/seed/club-activity.jpg`: File:National Chung Cheng University activity center Chinese orchestra club.jpg, Artificialworld01, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:National_Chung_Cheng_University_activity_center_Chinese_orchestra_club.jpg`.
- `assets/photos/seed/computer-lab.jpg`: File:Computer Room 403 in Lab Bldg of Foshan University (Beiyuan).jpg, Caiguanhao, CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:Computer_Room_403_in_Lab_Bldg_of_Foshan_University_(Beiyuan).jpg`.
- `assets/photos/seed/concert.jpg`: File:Students from across the United States conduct the final concert of the 10th Annual U.S. Army Band Conductors Workshop at the Rachel M. Schlesinger Concert Hall and Arts Center on July 18, 2025 in Alexandria, Virginia - 22.jpg, usarmyband, CC BY 4.0, `https://commons.wikimedia.org/wiki/File:Students_from_across_the_United_States_conduct_the_final_concert_of_the_10th_Annual_U.S._Army_Band_Conductors_Workshop_at_the_Rachel_M._Schlesinger_Concert_Hall_and_Arts_Center_on_July_18,_2025_in_Alexandria,_Virginia_-_22.jpg`.
- `assets/photos/seed/dorm-room.jpg`: File:Teachers' dormitory, University of Chittagong (01).jpg, Moheen Reeyad, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Teachers%27_dormitory,_University_of_Chittagong_(01).jpg`.
- `assets/photos/seed/lab-equipment.jpg`: File:Oregon State University Students, at the Forest Products Laboratory (20240709-FS-AFK-00964).jpg, Forest Service Photography, Public domain, `https://commons.wikimedia.org/wiki/File:Oregon_State_University_Students,_at_the_Forest_Products_Laboratory_(20240709-FS-AFK-00964).jpg`.
- `assets/photos/seed/lecture-hall.jpg`: File:STUDENTS OUTSIDE A LECTURE HALL AT THE HEBREW UNIVERSITY IN JERUSALEM. סטודנטים משוחחים באוניברסיטה העברית בהר הצופים, ירושלים.D10-093.jpg, Zoltan Kluger, Public domain, `https://commons.wikimedia.org/wiki/File:STUDENTS_OUTSIDE_A_LECTURE_HALL_AT_THE_HEBREW_UNIVERSITY_IN_JERUSALEM._%D7%A1%D7%98%D7%95%D7%93%D7%A0%D7%98%D7%99%D7%9D_%D7%9E%D7%A9%D7%95%D7%97%D7%97%D7%99%D7%9D_%D7%91%D7%90%D7%95%D7%A0%D7%99%D7%91%D7%A8%D7%A1%D7%99%D7%98%D7%94_%D7%94%D7%A2%D7%91%D7%A8%D7%99%D7%AA_%D7%91%D7%94%D7%A8_%D7%94%D7%A6%D7%95%D7%A4%D7%99%D7%9D,_%D7%99%D7%A8%D7%95%D7%A9%D7%9C%D7%99%D7%9D.D10-093.jpg`.
- `assets/photos/seed/library-study.jpg`: File:Library in basement of Plassey House, with study facilities, with two unidentified students (9369048459).jpg, Glucksman Library, No restrictions, `https://commons.wikimedia.org/wiki/File:Library_in_basement_of_Plassey_House,_with_study_facilities,_with_two_unidentified_students_(9369048459).jpg`.
- `assets/photos/seed/lost-keys.jpg`: File:Close-up of keys.jpg, martinak15 from United States, CC BY 2.0, `https://commons.wikimedia.org/wiki/File:Close-up_of_keys.jpg`.
- `assets/photos/seed/night-campus.jpg`: File:Jubilee Campus MMB A3 Atrium.jpg, mattbuck (category), CC BY-SA 3.0, `https://commons.wikimedia.org/wiki/File:Jubilee_Campus_MMB_A3_Atrium.jpg`.
- `assets/photos/seed/presentation.jpg`: File:Sustainable Portable Classroom - The Learning Kit.jpg, Drexel University Design Charrette, CC BY 3.0, `https://commons.wikimedia.org/wiki/File:Sustainable_Portable_Classroom_-_The_Learning_Kit.jpg`.
- `assets/photos/seed/rainy-campus.jpg`: File:Rain Pavilion 2.jpg, Set in Stone Project, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Rain_Pavilion_2.jpg`.
- `assets/photos/seed/sports-field.jpg`: File:Governor Visits University of Maryland Football Team (36526139690).jpg, Maryland GovPics, CC BY 2.0, `https://commons.wikimedia.org/wiki/File:Governor_Visits_University_of_Maryland_Football_Team_(36526139690).jpg`.
- `assets/photos/seed/student-center.jpg`: File:Schine Student Center spiral (Syracuse University) 01.jpg, Kiran891, CC BY-SA 4.0, `https://commons.wikimedia.org/wiki/File:Schine_Student_Center_spiral_(Syracuse_University)_01.jpg`.
- `assets/photos/seed/study-table.jpg`: File:Interior of University of Texas at Arlington Library (10003724).jpg, University of Texas at Arlington Photograph Collection, CC BY 4.0, `https://commons.wikimedia.org/wiki/File:Interior_of_University_of_Texas_at_Arlington_Library_(10003724).jpg`.
