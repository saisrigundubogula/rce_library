"""Idempotent seed for the RCE Digital Library.

Run: cd /app/backend && python seed.py
Never drops collections — each block only inserts when its collection is empty,
and demo users are upserted with $setOnInsert so later runs never clobber.
"""

import asyncio
import os
from datetime import timedelta

from lib.dates import as_utc
from lib.db import db, ensure_indexes
from lib.security import hash_password
from models.models import new_id, utcnow

CATEGORIES = [
    {"slug": "computer-science", "name": "Computer Science", "color": "#1B8BC7",
     "description": "Programming, algorithms, AI, networks and everything that runs the digital world."},
    {"slug": "mathematics", "name": "Mathematics", "color": "#2F855A",
     "description": "Engineering mathematics, statistics, discrete structures and numerical methods."},
    {"slug": "electronics", "name": "Electronics", "color": "#D47F1E",
     "description": "Circuits, signals, VLSI, embedded systems and communication engineering."},
    {"slug": "mechanical", "name": "Mechanical Engineering", "color": "#C8102E",
     "description": "Thermodynamics, fluid mechanics, machine design and manufacturing."},
    {"slug": "civil", "name": "Civil Engineering", "color": "#0D9488",
     "description": "Structures, concrete technology, surveying and geotechnical engineering."},
    {"slug": "general", "name": "General Knowledge", "color": "#7C5CB8",
     "description": "Biographies, communication skills, aptitude and books beyond the syllabus."},
]

# (title, author, publisher, edition, year, isbn, cat, copies, shelf, rack, floor, featured, description)
BOOKS = [
    ("Artificial Intelligence: A Modern Approach", "Stuart Russell & Peter Norvig", "Pearson", "4th", 2021, "9789332543510", "computer-science", 6, "S-01", "R-01", "Floor 2", True,
     "The definitive text on intelligent agents, search, planning, reasoning and machine learning. The standard reference for every AI course and placement interview."),
    ("Introduction to Algorithms", "Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest & Clifford Stein", "MIT Press", "4th", 2022, "9780262046305", "computer-science", 8, "S-01", "R-02", "Floor 2", True,
     "The famous CLRS — a rigorous treatment of data structures, graph algorithms, dynamic programming and complexity analysis. Essential for coding rounds."),
    ("Operating System Concepts", "Abraham Silberschatz, Peter B. Galvin & Greg Gagne", "Wiley", "10th", 2018, "9781119800361", "computer-science", 6, "S-02", "R-01", "Floor 2", False,
     "The dinosaur book: processes, threads, scheduling, memory, file systems and concurrency, with practical Windows and Linux case studies."),
    ("Computer Networking: A Top-Down Approach", "James F. Kurose & Keith W. Ross", "Pearson", "8th", 2021, "9780136629122", "computer-science", 5, "S-02", "R-03", "Floor 2", False,
     "Builds networking understanding from the application layer down to the physical layer, with Wireshark labs for every chapter."),
    ("Database System Concepts", "Abraham Silberschatz, Hank Korth & S. Sudarshan", "McGraw Hill", "7th", 2019, "9780078022159", "computer-science", 7, "S-03", "R-01", "Floor 2", True,
     "The standard DBMS text — relational design, SQL, normalization, transactions, concurrency control and recovery."),
    ("Clean Code", "Robert C. Martin", "Prentice Hall", "1st", 2008, "9780132350884", "computer-science", 4, "S-03", "R-04", "Floor 2", False,
     "A handbook of agile software craftsmanship: naming, functions, comments, error handling and the discipline of readable code."),
    ("Learning Python", "Mark Lutz", "O'Reilly Media", "5th", 2013, "9781449355739", "computer-science", 6, "S-04", "R-02", "Floor 2", False,
     "A comprehensive, beginner-friendly tour of core Python: types, statements, functions, classes, decorators and larger program patterns."),
    ("Machine Learning", "Tom M. Mitchell", "McGraw Hill", "1st", 1997, "9780070428072", "computer-science", 3, "S-04", "R-05", "Floor 2", False,
     "The classic conceptual foundation of machine learning — version spaces, decision trees, Bayesian and neural learning."),
    ("Data Structures and Algorithm Analysis in C++", "Mark Allen Weiss", "Pearson", "4th", 2013, "9780132847377", "computer-science", 5, "S-05", "R-01", "Floor 2", False,
     "Algorithm analysis with production-grade C++ implementations: lists, trees, hashing, heaps, sorting and graph algorithms."),
    ("The C Programming Language", "Brian W. Kernighan & Dennis M. Ritchie", "Prentice Hall", "2nd", 1988, "9780131103627", "computer-science", 6, "S-05", "R-03", "Floor 2", False,
     "K&R — the concise original definition of C. Small, sharp and still the fastest way to truly understand pointers."),
    ("Higher Engineering Mathematics", "Dr. B.S. Grewal", "Khanna Publishers", "45th", 2020, "9788174091955", "mathematics", 10, "S-10", "R-01", "Floor 1", True,
     "The most-referred engineering mathematics text in Indian colleges: calculus, ODEs, PDEs, transforms, statistics and numerical methods."),
    ("Advanced Engineering Mathematics", "Erwin Kreyszig", "Wiley", "10th", 2011, "9780470458365", "mathematics", 6, "S-10", "R-02", "Floor 1", False,
     "A broad, example-driven treatment of linear algebra, complex analysis, Fourier methods, PDEs and probability for engineers."),
    ("Discrete Mathematics and Its Applications", "Kenneth H. Rosen", "McGraw Hill", "8th", 2018, "9781259676512", "mathematics", 5, "S-11", "R-01", "Floor 1", False,
     "Logic, sets, relations, combinatorics, graph theory and number theory — the mathematics behind computer science."),
    ("Linear Algebra and Its Applications", "Gilbert Strang", "Cengage Learning", "4th", 2016, "9780030105678", "mathematics", 5, "S-11", "R-02", "Floor 1", False,
     "Strang's celebrated introduction to vector spaces, orthogonality, eigenvalues and applications in engineering and data science."),
    ("Probability and Statistics for Engineers and Scientists", "Ronald E. Walpole, Raymond Myers & Keying Ye", "Pearson", "9th", 2012, "9789332519010", "mathematics", 5, "S-12", "R-01", "Floor 1", False,
     "Distribution theory, estimation, hypothesis testing and regression, oriented squarely at engineering problems."),
    ("A Textbook of Engineering Mathematics", "N.P. Bali & Manish Goyal", "Laxmi Publications", "9th", 2015, "9789380386508", "mathematics", 4, "S-12", "R-03", "Floor 1", False,
     "Semester-friendly coverage of differential calculus, multiple integrals, series solutions and vector calculus with worked examples."),
    ("Microelectronic Circuits: Theory and Applications", "Adel S. Sedra & Kenneth C. Smith", "Oxford University Press", "8th", 2019, "9780190853464", "electronics", 6, "S-20", "R-01", "Floor 3", True,
     "The standard electronics sequence text: diodes, BJTs, MOSFETs, op-amps, feedback and frequency response."),
    ("Signals and Systems", "Alan V. Oppenheim, Alan S. Willsky & S. Hamid", "Pearson", "2nd", 1996, "9788132340010", "electronics", 5, "S-20", "R-02", "Floor 3", False,
     "Continuous and discrete signals, LTI systems, Fourier analysis, sampling and the Laplace/Z transforms."),
    ("Digital Signal Processing", "John G. Proakis & Dimitris G. Manolakis", "Pearson", "4th", 2006, "9780131873742", "electronics", 4, "S-21", "R-01", "Floor 3", False,
     "Discrete-time signals, DFT/FFT, digital filter design and multirate processing with engineering applications."),
    ("CMOS VLSI Design: A Circuits and Systems Perspective", "Neil H. E. Weste & David Money Harris", "Pearson", "4th", 2010, "9780321547996", "electronics", 4, "S-21", "R-03", "Floor 3", False,
     "From transistor-level design to system architecture: clocking, power, interconnect and modern VLSI methodologies."),
    ("Electronic Devices and Circuit Theory", "Robert L. Boylestad & Louis Nashelsky", "Pearson", "11th", 2013, "9789332542605", "electronics", 5, "S-22", "R-01", "Floor 3", False,
     "Semiconductor theory through amplifiers and op-amps with abundant solved circuit diagrams."),
    ("Control Systems Engineering", "Norman S. Nise", "Wiley", "8th", 2019, "9781119474227", "electronics", 4, "S-22", "R-02", "Floor 3", False,
     "Modelling, transfer functions, stability analysis, root locus and state-space design for feedback control."),
    ("Fluid Mechanics and Hydraulic Machines", "Dr. R.K. Bansal", "Laxmi Publications", "9th", 2017, "9788131808047", "mechanical", 8, "S-30", "R-01", "Floor 4", True,
     "Fluid properties, flow through pipes, turbines and pumps — the most borrowed mechanical title at RCE."),
    ("Engineering Thermodynamics", "P.K. Nag", "McGraw Hill", "4th", 2016, "9789339222012", "mechanical", 5, "S-30", "R-02", "Floor 4", False,
     "First and second laws, entropy, availability, power and refrigeration cycles with clear physical reasoning."),
    ("A Textbook of Machine Design", "R.S. Khurmi & J.K. Gupta", "Eurasia Publishing House", "14th", 2005, "9788121925372", "mechanical", 4, "S-31", "R-01", "Floor 4", False,
     "Design of joints, shafts, gears, bearings and springs following Indian standards and codes."),
    ("Manufacturing Engineering and Technology", "Serope Kalpakjian & Steven R. Schmid", "Pearson", "7th", 2014, "9789810692816", "mechanical", 4, "S-31", "R-02", "Floor 4", False,
     "Casting, forming, machining, welding and modern additive manufacturing with metrology and quality control."),
    ("Strength of Materials", "R.K. Bansal", "Laxmi Publications", "6th", 2018, "9788131809587", "mechanical", 4, "S-32", "R-01", "Floor 4", False,
     "Stress-strain, shear force and bending moments, torsion, columns and springs with a large bank of problems."),
    ("Heat and Mass Transfer", "Yunus A. Cengel & Afshin J. Ghajar", "McGraw Hill", "5th", 2015, "9789339223019", "mechanical", 4, "S-32", "R-02", "Floor 4", False,
     "Conduction, convection, radiation and heat exchanger design with everyday engineering examples."),
    ("Design of Reinforced Concrete Structures", "N. Krishna Raju", "CBS Publishers", "4th", 2016, "9789387482265", "civil", 5, "S-40", "R-01", "Floor 5", True,
     "Limit-state design of beams, slabs, columns and footings per IS 456, with detailed design aids."),
    ("Structural Analysis", "R.C. Hibbeler", "Pearson", "10th", 2018, "9789353492855", "civil", 4, "S-40", "R-02", "Floor 5", False,
     "Determinacy, influence lines, deflections, and matrix methods for analysing structures."),
    ("Surveying and Levelling", "N.N. Basak", "McGraw Hill", "4th", 2018, "9789339219593", "civil", 5, "S-41", "R-01", "Floor 5", False,
     "Chain, compass, theodolite, tacheometry and modern total-station surveying with field procedures."),
    ("Concrete Technology: Theory and Practice", "M.S. Shetty", "S. Chand", "8th", 2019, "9788121900035", "civil", 6, "S-41", "R-02", "Floor 5", False,
     "Cement chemistry, aggregate behaviour, mix design, admixtures and durability of concrete structures."),
    ("Geotechnical Engineering", "K.R. Arora", "Standard Publishers Distributors", "5th", 2012, "9788180140283", "civil", 4, "S-42", "R-01", "Floor 5", False,
     "Soil mechanics and foundation engineering: permeability, consolidation, bearing capacity and slope stability."),
    ("Sapiens: A Brief History of Humankind", "Yuval Noah Harari", "Penguin", "1st", 2016, "9780099590088", "general", 4, "S-50", "R-01", "Floor 2", True,
     "How an insignificant ape came to rule the planet — a sweeping, readable history of human cognition, agriculture and science."),
    ("Wings of Fire", "Dr. A.P.J. Abdul Kalam with Arun Tiwari", "Universities Press", "1st", 1999, "9788173711465", "general", 8, "S-50", "R-02", "Floor 2", True,
     "The autobiography of India's missile scientist and President — the most inspiring engineering career book ever written in India."),
    ("Atomic Habits", "James Clear", "Penguin Business", "1st", 2018, "9781847941831", "general", 6, "S-51", "R-01", "Floor 2", False,
     "A practical system of tiny behavioural changes that compound into remarkable academic and personal results."),
    ("How to Win Friends and Influence People", "Dale Carnegie", "Ebury Press", "1st", 1936, "9780091906818", "general", 5, "S-51", "R-02", "Floor 2", False,
     "The timeless manual on communication and empathy — indispensable before campus placement interviews."),
    ("Manorama Yearbook 2024", "Mammen Mathew (ed.)", "Malayala Manorama", "55th", 2024, "9789388774075", "general", 3, "S-52", "R-01", "Floor 2", False,
     "India's largest-selling general knowledge update: current affairs, science, sports and competitive-exam digest."),
]

USERS = [
    {"full_name": "K. Ramesh", "student_id": "STAFF-LIB-01", "email": "librarian@rce.edu.in",
     "department": "Central Library", "year_of_study": "Staff", "role": "admin"},
    {"full_name": "Ananya Sharma", "student_id": "22RCE0512", "email": "ananya.sharma@rce.edu.in",
     "department": "Computer Science & Engineering", "year_of_study": "3rd Year", "role": "student"},
    {"full_name": "Rohit Verma", "student_id": "21RCE0347", "email": "rohit.verma@rce.edu.in",
     "department": "Electronics & Communication", "year_of_study": "4th Year", "role": "student"},
]

FEEDBACK = [
    {"rating": 5, "category": "experience", "message": "The digital catalogue makes it so easy to check whether a book is on the shelf before walking over. Beautiful interface too!", "name": "Ananya Sharma"},
    {"rating": 4, "category": "availability", "message": "Most core textbooks have enough copies. It would help if CLRS had a couple more in exam weeks.", "name": "Rohit Verma"},
    {"rating": 5, "category": "suggestion", "message": "Please add more books on cloud computing and Kubernetes — placements are moving that way.", "name": "P. Sai Kiran"},
    {"rating": 4, "category": "usability", "message": "The shelf and rack location on each book page saved me so much time today.", "name": "M. Divya"},
    {"rating": 3, "category": "general", "message": "Reading hall fills up fast before internals. Otherwise the library is excellent.", "name": "V. Harish"},
]


async def seed_books() -> None:
    if await db.books.count_documents({}) > 0:
        print("books: already seeded, skipping")
        return
    await db.categories.insert_many([dict(c) for c in CATEGORIES])
    docs = []
    base = utcnow()
    for i, (title, author, pub, ed, year, isbn, cat, copies, shelf, rack, floor, featured, desc) in enumerate(BOOKS):
        cat_info = next(c for c in CATEGORIES if c["slug"] == cat)
        prefix = "".join(w[0] for w in cat_info["name"].upper().split())
        docs.append(
            {
                "id": new_id(),
                "book_code": f"RCE-{prefix}-{i + 1:03d}",
                "isbn": isbn,
                "title": title,
                "author": author,
                "publisher": pub,
                "edition": ed,
                "publication_year": year,
                "category": cat,
                "category_name": cat_info["name"],
                "description": desc,
                "cover_path": None,
                "total_copies": copies,
                "available_copies": copies,
                "shelf_number": shelf,
                "rack_number": rack,
                "floor": floor,
                "featured": featured,
                "times_borrowed": 0,
                "created_at": base - timedelta(days=i * 3),
            }
        )
    await db.books.insert_many(docs)
    print(f"books: seeded {len(docs)} titles across {len(CATEGORIES)} categories")


async def seed_users() -> None:
    seeded = 0
    skipped_roles: set[str] = set()
    for u in USERS:
        password = os.environ.get(
            "SEED_LIBRARIAN_PASSWORD" if u["role"] == "admin" else "SEED_STUDENT_PASSWORD"
        )
        if not password:
            skipped_roles.add(u["role"])
            continue
        await db.users.update_one(
            {"email": u["email"]},
            {
                "$setOnInsert": {
                    "id": new_id(),
                    "full_name": u["full_name"],
                    "student_id": u["student_id"],
                    "email": u["email"],
                    "department": u["department"],
                    "year_of_study": u["year_of_study"],
                    "role": u["role"],
                    "demo": True,  # fictional address: reminder emails go to the test inbox
                    "password_hash": hash_password(password),
                    "created_at": utcnow(),
                }
            },
            upsert=True,
        )
        seeded += 1
    print(f"users: {seeded} demo accounts ensured ($setOnInsert, passwords never overwritten)")
    if skipped_roles:
        print(f"users: skipped demo account roles without configured seed passwords: {', '.join(sorted(skipped_roles))}")


async def seed_circulation() -> None:
    if await db.borrow_transactions.count_documents({}) > 0:
        print("circulation: already seeded, skipping")
        return
    books = await db.books.find().to_list(100)
    students = await db.users.find({"role": "student"}).to_list(10)
    if not books or not students:
        print("circulation: skipped (needs books and students first)")
        return

    now = utcnow()
    txns: list[dict] = []
    # Six months of returned history for the analytics charts.
    for i in range(36):
        b = books[i % len(books)]
        s = students[i % len(students)]
        borrow = now - timedelta(days=18 + i * 4, hours=(i * 7) % 9)
        txns.append(
            {
                "id": new_id(),
                "book_id": b["id"],
                "book_title": b["title"],
                "book_code": b.get("book_code", ""),
                "student_user_id": s["id"],
                "student_ref": s["student_id"],
                "student_name": s["full_name"],
                "borrow_date": borrow,
                "due_date": borrow + timedelta(days=14),
                "return_date": borrow + timedelta(days=6 + (i % 8)),
                "status": "returned",
            }
        )
    # Active loans: one overdue, two healthy.
    active_specs = [
        (books[0], students[0], -16, -2),   # borrowed 16 days ago → overdue by 2 days
        (books[2], students[0], -6, 8),     # due in 8 days
        (books[16], students[1], -9, 5),    # due in 5 days
    ]
    for b, s, offset_borrow, offset_due in active_specs:
        borrow = now + timedelta(days=offset_borrow)
        txns.append(
            {
                "id": new_id(),
                "book_id": b["id"],
                "book_title": b["title"],
                "book_code": b.get("book_code", ""),
                "student_user_id": s["id"],
                "student_ref": s["student_id"],
                "student_name": s["full_name"],
                "borrow_date": borrow,
                "due_date": now + timedelta(days=offset_due),
                "return_date": None,
                "status": "active",
            }
        )
    await db.borrow_transactions.insert_many(txns)

    # Pending requests for the librarian's approval queue.
    requests = [
        (books[5], students[0], "Needed for a coding-practice series I'm following."),
        (books[34], students[1], "Pre-placement reading."),
    ]
    for b, s, note in requests:
        await db.borrow_requests.insert_one(
            {
                "id": new_id(),
                "book_id": b["id"],
                "book_title": b["title"],
                "book_code": b.get("book_code", ""),
                "student_user_id": s["id"],
                "student_ref": s["student_id"],
                "student_name": s["full_name"],
                "status": "pending",
                "note": note,
                "rejection_reason": None,
                "created_at": now - timedelta(days=1),
                "decided_at": None,
            }
        )

    # Reflect reality on the catalogue: availability minus active loans + popularity.
    for b in books:
        active = sum(1 for t in txns if t["book_id"] == b["id"] and t["status"] == "active")
        total_loans = sum(1 for t in txns if t["book_id"] == b["id"])
        await db.books.update_one(
            {"id": b["id"]},
            {"$set": {"available_copies": max(b["total_copies"] - active, 0), "times_borrowed": total_loans}},
        )
    print(f"circulation: seeded {len(txns)} transactions and {len(requests)} pending requests")


async def seed_notifications() -> None:
    students = await db.users.find({"role": "student"}).to_list(10)
    if not students or await db.notifications.count_documents({}) > 0:
        return
    s = students[0]
    await db.notifications.insert_many(
        [
            {
                "id": new_id(),
                "student_user_id": s["id"],
                "title": "Welcome to RCE Digital Library",
                "body": "Your student account is ready. Discover books, request loans and track everything from this dashboard.",
                "kind": "info",
                "is_read": False,
                "created_at": utcnow() - timedelta(days=2),
            },
            {
                "id": new_id(),
                "student_user_id": s["id"],
                "title": "Overdue notice",
                "body": "'Artificial Intelligence: A Modern Approach' is past its due date. A fine of Rs. 5 per day applies — return it at the circulation desk.",
                "kind": "warning",
                "is_read": False,
                "created_at": utcnow() - timedelta(days=1),
            },
        ]
    )
    print("notifications: welcome + overdue sample for the demo student")


async def seed_feedback() -> None:
    if await db.feedback.count_documents({}) > 0:
        return
    await db.feedback.insert_many(
        [
            {
                "id": new_id(),
                "rating": f["rating"],
                "category": f["category"],
                "message": f["message"],
                "book_suggestion": None,
                "name": f["name"],
                "email": None,
                "student_ref": None,
                "created_at": utcnow() - timedelta(days=3 + i),
            }
            for i, f in enumerate(FEEDBACK)
        ]
    )
    print(f"feedback: seeded {len(FEEDBACK)} submissions")


LEADERBOARD_STUDENTS = [
    # (name, student_id, email, department, year, months-ago pattern of borrow counts [this month, -1, -2, ...])
    ("Sai Kiran Reddy", "22RCE0218", "saikiran.reddy@rce.edu.in", "Computer Science & Engineering", "3rd Year", [2, 3, 2, 1]),
    ("Divya Lakshmi", "23RCE0634", "divya.lakshmi@rce.edu.in", "Information Technology", "2nd Year", [1, 2, 2, 1, 1, 2]),
    ("Harish Varma", "21RCE0122", "harish.varma@rce.edu.in", "Mechanical Engineering", "4th Year", [0, 2, 1, 1]),
    ("Keerthi Priya", "22RCE0477", "keerthi.priya@rce.edu.in", "Electronics & Communication", "3rd Year", [1, 1, 2]),
    ("Naveen Kumar", "23RCE0311", "naveen.kumar@rce.edu.in", "Civil Engineering", "2nd Year", [1, 1]),
    ("Swathi Durga", "21RCE0590", "swathi.durga@rce.edu.in", "Electrical & Electronics", "4th Year", [2, 1, 1, 1, 0, 1]),
    ("Manoj Teja", "24RCE0102", "manoj.teja@rce.edu.in", "Mechanical Engineering", "1st Year", [1, 0, 1]),
    ("Lavanya Sri", "22RCE0745", "lavanya.sri@rce.edu.in", "Civil Engineering", "3rd Year", [1, 2, 1, 1]),
    ("Pavan Kalyan", "23RCE0158", "pavan.kalyan@rce.edu.in", "Information Technology", "2nd Year", [0, 1, 1]),
]


async def seed_leaderboard_students() -> None:
    """Demo students across departments with RETURNED history only (inventory untouched)."""
    password = os.environ.get("SEED_STUDENT_PASSWORD")
    if not password:
        print("leaderboard: skipped demo students (SEED_STUDENT_PASSWORD is not configured)")
        return
    books = await db.books.find({}, {"_id": 0, "id": 1, "title": 1, "book_code": 1}).sort("title", 1).to_list(100)
    if not books:
        return
    now = utcnow()
    added = 0
    for idx, (name, sid, email, dept, year, pattern) in enumerate(LEADERBOARD_STUDENTS):
        await db.users.update_one(
            {"email": email},
            {"$setOnInsert": {"id": new_id(), "full_name": name, "student_id": sid, "email": email, "department": dept,
                              "year_of_study": year, "role": "student", "demo": True,
                              "password_hash": hash_password(password), "created_at": now - timedelta(days=200)}},
            upsert=True,
        )
        user = await db.users.find_one({"email": email})
        if await db.borrow_transactions.count_documents({"student_user_id": user["id"]}):
            continue
        txns, n = [], 0
        for months_ago, count in enumerate(pattern):
            for c in range(count):
                if months_ago == 0:
                    borrow = now - timedelta(hours=3 + c)  # this month, safely in the past
                    returned = borrow + timedelta(hours=1)
                else:
                    borrow = now - timedelta(days=30 * months_ago + 3 * c + idx % 5)
                    returned = borrow + timedelta(days=5 + c)
                b = books[(idx * 7 + n) % len(books)]
                n += 1
                txns.append({"id": new_id(), "book_id": b["id"], "book_title": b["title"], "book_code": b.get("book_code", ""),
                             "student_user_id": user["id"], "student_ref": sid, "student_name": name,
                             "borrow_date": borrow, "due_date": borrow + timedelta(days=14), "return_date": returned,
                             "status": "returned", "renewed": False, "renewal_status": None})
        if txns:
            await db.borrow_transactions.insert_many(txns)
            added += 1
    print(f"leaderboard: ensured {len(LEADERBOARD_STUDENTS)} demo students across departments ({added} given history)")


async def main() -> None:
    await ensure_indexes()
    await seed_books()
    await seed_users()
    await seed_circulation()
    await seed_notifications()
    await seed_feedback()
    await seed_leaderboard_students()
    counts = {
        c: await db[c].count_documents({})
        for c in ["categories", "books", "users", "borrow_requests", "borrow_transactions", "notifications", "feedback"]
    }
    print("collections:", counts)


if __name__ == "__main__":
    asyncio.run(main())