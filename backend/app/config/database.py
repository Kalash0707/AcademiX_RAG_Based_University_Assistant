import logging
import time
from motor.motor_asyncio import AsyncIOMotorClient
from .settings import settings

logger = logging.getLogger(__name__)


class Database:
    client: AsyncIOMotorClient = None
    db = None


db_instance = Database()


class DatabaseProxy:
    def __getattr__(self, name):
        if db_instance.db is None:
            return None
        return getattr(db_instance.db, name)

    def __getitem__(self, name):
        if db_instance.db is None:
            return None
        return db_instance.db[name]


db = DatabaseProxy()


async def ensure_indexes():
    """Create MongoDB indexes for fast user/session scoped lookups and sorting."""
    if db_instance.db is None:
        return
    t0 = time.perf_counter()
    try:
        # Documents indexes
        await db_instance.db.documents.create_index([("userId", 1), ("uploadDate", -1)], background=True)
        await db_instance.db.documents.create_index([("sessionId", 1), ("uploadDate", -1)], background=True)
        await db_instance.db.documents.create_index([("documentId", 1)], background=True)
        await db_instance.db.documents.create_index([("userId", 1), ("status", 1)], background=True)

        # Users index
        await db_instance.db.users.create_index([("email", 1)], unique=True, background=True)

        # Chat history indexes
        await db_instance.db.chat_history.create_index([("document_id", 1), ("timestamp", 1)], background=True)
        await db_instance.db.chat_history.create_index([("userId", 1), ("timestamp", -1)], background=True)
        logger.info(f"[MongoDB] Ensured collection indexes in {time.perf_counter() - t0:.2f}s")
    except Exception as e:
        logger.warning(f"[MongoDB] Index creation warning (non-fatal): {e}")


async def connect_to_mongo():
    t0 = time.perf_counter()
    db_instance.client = AsyncIOMotorClient(
        settings.MONGODB_URI,
        maxPoolSize=50,
        minPoolSize=2,
        serverSelectionTimeoutMS=10_000,
        connectTimeoutMS=10_000,
        socketTimeoutMS=25_000,
    )
    db_instance.db = db_instance.client[settings.DATABASE_NAME]
    try:
        # Warm connection pool immediately at startup
        await db_instance.client.admin.command("ping")
        logger.info(f"[MongoDB] Connected & pinged '{settings.DATABASE_NAME}' in {time.perf_counter() - t0:.2f}s")
    except Exception as e:
        logger.warning(f"[MongoDB] Initial ping failed ({time.perf_counter() - t0:.2f}s): {e}")


async def close_mongo_connection():
    if db_instance.client:
        db_instance.client.close()
        logger.info("Closed MongoDB connection")


def get_database():
    return db_instance.db


def find_with_projection(collection, query: dict, projection: dict):
    """Call collection.find(query, projection) safely (falls back for 1-arg test mocks)."""
    try:
        return collection.find(query, projection)
    except TypeError:
        return collection.find(query)


async def find_one_with_projection(collection, query: dict, projection: dict):
    """Call collection.find_one(query, projection) safely (falls back for 1-arg test mocks)."""
    try:
        return await collection.find_one(query, projection)
    except TypeError:
        return await collection.find_one(query)
